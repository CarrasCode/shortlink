import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { routes } from '../../app.routes';
import { LoginPage } from './login-page';
import { RegisterPage } from './register-page';
import { ResendVerificationPage } from './resend-verification-page';
import { VerifyPage } from './verify-page';

@Component({ imports: [RouterOutlet], template: '<router-outlet />' }) class FormHost {}

describe('authentication form mechanics', () => {
  let fixture: ComponentFixture<FormHost>; let http: HttpTestingController;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [FormHost], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)] }).compileComponents();
    fixture = TestBed.createComponent(FormHost); http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  const input = (name: string, value: string) => { const e = fixture.nativeElement.querySelector(`[name="${name}"]`) as HTMLInputElement; e.value = value; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return e; };
  const submit = (key = false) => { const form = fixture.nativeElement.querySelector('form') as HTMLFormElement; if (key) input(form.querySelector('input')!.getAttribute('name')!, (form.querySelector('input') as HTMLInputElement).value).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); else form.requestSubmit(); fixture.detectChanges(); return { form, button: form.querySelector('button[type="submit"]') as HTMLButtonElement }; };
  const fill = (path: string) => TestBed.inject(Router).navigateByUrl(path).then(() => fixture.detectChanges());

  it('proves native Enter, disabled pending state, and duplicate protection on every form', async () => {
    for (const [path, values, endpoint] of [
      ['/app/register', { email: 'person@example.com', password: 'long-enough-password', confirm: 'long-enough-password' }, '/api/v1/auth/register'],
      ['/app/login', { email: 'person@example.com', password: 'long-enough-password' }, '/api/v1/auth/login'],
      ['/app/verify', { token: 'pasted-token' }, '/api/v1/auth/verify'],
      ['/app/resend-verification', { email: 'person@example.com' }, '/api/v1/auth/resend-verification'],
    ] as const) {
      await fill(path); Object.entries(values).forEach(([name, value]) => input(name, value));
      const first = submit(true); expect(first.button.disabled).toBe(true); first.form.requestSubmit();
      const requests = http.match(endpoint); expect(requests).toHaveLength(1); requests[0].flush(null, { status: endpoint.endsWith('login') ? 204 : 202, statusText: 'Accepted' });
    }
  });

  it('proves password visibility, visible rule, and mismatch recovery through the DOM', async () => {
    await fill('/app/register');
    const password = input('password', 'short'); input('confirm', 'different-password');
    expect(fixture.nativeElement.textContent).toContain('Use at least 12 characters.');
    submit(); expect(http.match('/api/v1/auth/register')).toHaveLength(0);
    input('password', 'long-enough-password'); input('confirm', 'long-enough-password');
    fixture.nativeElement.querySelectorAll('button[type="button"]')[0].click(); fixture.nativeElement.querySelectorAll('button[type="button"]')[1].click(); fixture.detectChanges();
    expect(password.type).toBe('text'); expect(password.nextElementSibling?.getAttribute('aria-pressed')).toBe('true');
    expect((fixture.nativeElement.querySelector('#register-confirm') as HTMLInputElement).type).toBe('text');
    expect(fixture.nativeElement.querySelectorAll('button[type="button"]')[1].getAttribute('aria-pressed')).toBe('true');
    await fill('/app/login'); const loginPassword = input('password', 'long-enough-password'); const toggle = fixture.nativeElement.querySelector('button[type="button"]') as HTMLButtonElement; toggle.click(); fixture.detectChanges();
    expect(loginPassword.type).toBe('text'); expect(toggle.getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps register and resend outcomes neutral on success and error', async () => {
    for (const [path, endpoint, status] of [['/app/register', '/api/v1/auth/register', 500], ['/app/resend-verification', '/api/v1/auth/resend-verification', 500], ['/app/register', '/api/v1/auth/register', 202]] as const) {
      await fill(path); input('email', 'person@example.com'); if (path.endsWith('register')) { input('password', 'long-enough-password'); input('confirm', 'long-enough-password'); } submit();
      http.expectOne(endpoint).flush(null, { status, statusText: status === 202 ? 'Accepted' : 'Server Error' }); await fixture.whenStable(); expect(TestBed.inject(Router).url).toBe('/app/check-email'); expect(fixture.nativeElement.textContent).toContain('same whether or not an account exists'); expect(fixture.nativeElement.textContent).not.toMatch(/backend|trace|registered/i);
    }
  });

  it('keeps login failure generic and leaves resend verification available', async () => {
    await fill('/app/login'); input('email', 'person@example.com'); input('password', 'long-enough-password'); submit();
    http.expectOne('/api/v1/auth/login').flush({ detail: 'backend detail', traceId: 'secret-trace' }, { status: 401, statusText: 'Unauthorized' }); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).not.toMatch(/backend|trace|secret/i);
    expect(fixture.nativeElement.querySelector('a[href="/app/resend-verification"]')).not.toBeNull();
  });
});
