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
  const submit = (key = false) => {
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    if (key) {
      const field = form.querySelector('input') as HTMLInputElement;
      const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      field.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
    form.requestSubmit();
    fixture.detectChanges();
    return { form, button: form.querySelector('button[type="submit"]') as HTMLButtonElement };
  };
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

  it('keeps all login and registration password toggles integrated and keyboard-safe', async () => {
    await fill('/app/register');
    input('password', 'short'); input('confirm', 'different-password');
    expect(fixture.nativeElement.textContent).toContain('Usa al menos 12 caracteres.');
    submit(); expect(http.match('/api/v1/auth/register')).toHaveLength(0);
    input('password', 'long-enough-password'); input('confirm', 'long-enough-password');
    exerciseToggle('register-password', 'contraseña', '/api/v1/auth/register');
    exerciseToggle('register-confirm', 'confirmación de contraseña', '/api/v1/auth/register');

    await fill('/app/login');
    input('password', 'long-enough-password');
    exerciseToggle('login-password', 'contraseña', '/api/v1/auth/login');
  });

  function exerciseToggle(id: string, subject: string, endpoint: string): void {
    const field = fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement;
    const toggle = fixture.nativeElement.querySelector(
      `button[aria-controls="${id}"]`,
    ) as HTMLButtonElement;
    const activate = (key?: 'Enter' | ' '): void => {
      toggle.focus();
      if (key) {
        toggle.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      }
      toggle.click();
      fixture.detectChanges();
      expect(document.activeElement).toBe(toggle);
      expect(http.match(endpoint)).toHaveLength(0);
    };

    expect(field.closest('.password-field')).not.toBeNull();
    expect(field.type).toBe('password');
    expect(toggle.getAttribute('aria-controls')).toBe(id);
    expect(toggle.getAttribute('aria-label')).toBe(`Mostrar ${subject}`);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');

    activate();
    expect(field.type).toBe('text');
    expect(toggle.getAttribute('aria-label')).toBe(`Ocultar ${subject}`);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');

    activate('Enter');
    expect(field.type).toBe('password');
    expect(toggle.getAttribute('aria-label')).toBe(`Mostrar ${subject}`);

    activate(' ');
    expect(field.type).toBe('text');
    expect(toggle.getAttribute('aria-label')).toBe(`Ocultar ${subject}`);
  }

  it('keeps register and resend outcomes neutral on success and error', async () => {
    for (const [path, endpoint, status] of [['/app/register', '/api/v1/auth/register', 500], ['/app/resend-verification', '/api/v1/auth/resend-verification', 500], ['/app/register', '/api/v1/auth/register', 202]] as const) {
      await fill(path); input('email', 'person@example.com'); if (path.endsWith('register')) { input('password', 'long-enough-password'); input('confirm', 'long-enough-password'); } submit();
      http.expectOne(endpoint).flush(null, { status, statusText: status === 202 ? 'Accepted' : 'Server Error' }); await fixture.whenStable(); expect(TestBed.inject(Router).url).toBe('/app/check-email'); expect(fixture.nativeElement.textContent).toContain('exista o no una cuenta'); expect(fixture.nativeElement.textContent).not.toMatch(/backend|trace|registered/i);
    }
  });

  it('keeps login failure generic and leaves recovery available without exposing resend', async () => {
    await fill('/app/login'); input('email', 'person@example.com'); input('password', 'long-enough-password'); submit();
    http.expectOne('/api/v1/auth/login').flush({ code: 'AUTHENTICATION_FAILED', detail: 'backend detail', traceId: 'secret-trace' }, { status: 401, statusText: 'Unauthorized' }); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).not.toMatch(/backend|trace|secret/i);
    expect(fixture.nativeElement.querySelector('a[href="/app/recover"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/app/register"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/app/resend-verification"]')).toBeNull();
  });
});
