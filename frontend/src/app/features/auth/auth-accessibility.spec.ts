import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { routes } from '../../app.routes';

@Component({ imports: [RouterOutlet], template: '<router-outlet />' }) class AccessibilityHost {}

describe('authentication accessibility and focus', () => {
  let fixture: ComponentFixture<AccessibilityHost>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [AccessibilityHost], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)] }).compileComponents();
    fixture = TestBed.createComponent(AccessibilityHost);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const navigate = async (path: string) => {
    await TestBed.inject(Router).navigateByUrl(path);
    fixture.detectChanges();
  };

  const assertMatrix = (root: HTMLElement, invalid: boolean) => {
    for (const input of Array.from(root.querySelectorAll('input'))) {
      expect(root.querySelector(`label[for="${input.id}"]`)).not.toBeNull();
      expect(input.getAttribute('aria-invalid')).toBe(String(invalid));
      for (const id of (input.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)) {
        expect(root.querySelector(`#${id}`)).not.toBeNull();
      }
    }
    const alert = root.querySelector('[role="alert"]') as HTMLElement;
    expect(alert?.getAttribute('aria-live')).toBe('assertive');
    expect(root.querySelector('[aria-live="polite"]')).not.toBeNull();
    for (const button of Array.from(root.querySelectorAll('button[aria-pressed]'))) expect(button.getAttribute('aria-label')).toBeTruthy();
  };

  const input = (root: HTMLElement, id: string, value: string) => {
    const element = root.querySelector(`#${id}`) as HTMLInputElement;
    element.value = value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  };

  it('keeps every described-by token, invalid value, role, and live pairing resolved across idle and invalid states', async () => {
    for (const path of ['/app/register', '/app/login', '/app/verify', '/app/resend-verification']) {
      await navigate(path);
      const root = fixture.nativeElement as HTMLElement;
      assertMatrix(root, false);
      (root.querySelector('form') as HTMLFormElement).requestSubmit();
      fixture.detectChanges();
      assertMatrix(root, true);
      expect((root.querySelector('[role="alert"]') as HTMLElement).textContent?.trim()).toBeTruthy();
      expect(document.activeElement?.matches('input[aria-invalid="true"], [role="alert"]')).toBe(true);
    }
  });

  it('keeps the rendered matrix valid while pending and proves assertive API errors or neutral completion', async () => {
    const cases = [
      ['/app/register', 'register', 202, 'check-email-heading'],
      ['/app/login', 'login', 401, 'login-error'],
      ['/app/verify', 'verify', 400, 'verify-error'],
      ['/app/resend-verification', 'resend-verification', 500, 'check-email-heading'],
    ] as const;
    for (const [path, action, status, focusId] of cases) {
      await navigate(path);
      const root = fixture.nativeElement as HTMLElement;
      if (action === 'verify') input(root, 'verification-token', 'pasted-token');
      else input(root, action === 'resend-verification' ? 'resend-email' : `${action}-email`, 'person@example.com');
      if (action === 'register' || action === 'login') input(root, `${action}-password`, 'long-enough-password');
      if (action === 'register') input(root, 'register-confirm', 'long-enough-password');
      (root.querySelector('form') as HTMLFormElement).requestSubmit();
      fixture.detectChanges();
      assertMatrix(root, false);
      expect((root.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
      http.expectOne(`/api/v1/auth/${action}`).flush(null, { status, statusText: 'Result' });
      await fixture.whenStable();
      fixture.detectChanges();
      const current = fixture.nativeElement as HTMLElement;
      if (focusId === 'check-email-heading') {
        expect(TestBed.inject(Router).url).toBe('/app/check-email');
        expect(document.activeElement?.id).toBe(focusId);
        expect(current.querySelector('[aria-live="polite"]')?.textContent?.trim()).toBeTruthy();
      } else {
        assertMatrix(current, false);
        expect(current.querySelector('[role="alert"]')?.textContent?.trim()).toBeTruthy();
        expect(document.activeElement?.id).toBe(focusId);
      }
    }
  });

  it('focuses API errors and destination headings through real RouterOutlet navigation', async () => {
    await navigate('/app/login');
    const login = fixture.nativeElement as HTMLElement;
    (login.querySelector('#login-email') as HTMLInputElement).value = 'person@example.com';
    (login.querySelector('#login-email') as HTMLInputElement).dispatchEvent(new Event('input', { bubbles: true }));
    (login.querySelector('#login-password') as HTMLInputElement).value = 'long-enough-password';
    (login.querySelector('#login-password') as HTMLInputElement).dispatchEvent(new Event('input', { bubbles: true }));
    (login.querySelector('form') as HTMLFormElement).requestSubmit();
    http.expectOne('/api/v1/auth/login').flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(document.activeElement?.id).toBe('login-error');

    await navigate('/app/verify');
    const invalidVerify = fixture.nativeElement as HTMLElement;
    (invalidVerify.querySelector('#verification-token') as HTMLInputElement).value = 'pasted-token';
    (invalidVerify.querySelector('#verification-token') as HTMLInputElement).dispatchEvent(new Event('input', { bubbles: true }));
    (invalidVerify.querySelector('form') as HTMLFormElement).requestSubmit();
    http.expectOne('/api/v1/auth/verify').flush(null, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(document.activeElement?.id).toBe('verify-error');

    await navigate('/app/register');
    const register = fixture.nativeElement as HTMLElement;
    for (const [id, value] of [['register-email', 'person@example.com'], ['register-password', 'long-enough-password'], ['register-confirm', 'long-enough-password']]) {
      const input = register.querySelector(`#${id}`) as HTMLInputElement; input.value = value; input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    (register.querySelector('form') as HTMLFormElement).requestSubmit();
    http.expectOne('/api/v1/auth/register').flush(null, { status: 202, statusText: 'Accepted' });
    await fixture.whenStable(); fixture.detectChanges();
    expect(document.activeElement?.id).toBe('check-email-heading');

    await navigate('/app/resend-verification');
    const resend = fixture.nativeElement as HTMLElement;
    const resendEmail = resend.querySelector('#resend-email') as HTMLInputElement; resendEmail.value = 'person@example.com'; resendEmail.dispatchEvent(new Event('input', { bubbles: true }));
    (resend.querySelector('form') as HTMLFormElement).requestSubmit();
    http.expectOne('/api/v1/auth/resend-verification').flush(null, { status: 500, statusText: 'Server Error' });
    await fixture.whenStable(); fixture.detectChanges();
    expect(document.activeElement?.id).toBe('check-email-heading');

    await navigate('/app/verify');
    const verify = fixture.nativeElement as HTMLElement;
    const token = verify.querySelector('#verification-token') as HTMLInputElement; token.value = 'pasted-token'; token.dispatchEvent(new Event('input', { bubbles: true }));
    (verify.querySelector('form') as HTMLFormElement).requestSubmit();
    http.expectOne('/api/v1/auth/verify').flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable(); fixture.detectChanges();
    expect(document.activeElement?.id).toBe('login-heading');
  });
});
