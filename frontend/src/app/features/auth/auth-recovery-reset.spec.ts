import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, RouterOutlet, provideRouter } from '@angular/router';

import { routes } from '../../app.routes';
import { NotificationStore } from '../../shared/notifications/notification-store';
import { RecoverPage } from './recover-page';
import { RecoveryEmailSentPage } from './recovery-email-sent-page';
import { ResetPage } from './reset-page';

@Component({ imports: [RouterOutlet], template: '<router-outlet />' }) class RecoveryHost {}

describe('recovery and reset journeys', () => {
  let fixture: ComponentFixture<RecoveryHost>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [RecoveryHost], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)] }).compileComponents();
    fixture = TestBed.createComponent(RecoveryHost); http = TestBed.inject(HttpTestingController); fixture.detectChanges();
    TestBed.inject(NotificationStore).clear();
  });
  afterEach(() => { TestBed.inject(NotificationStore).clear(); http.verify(); });

  const navigate = async (path: string) => { await TestBed.inject(Router).navigateByUrl(path); fixture.detectChanges(); };
  const input = (id: string, value: string) => { const element = fixture.nativeElement.querySelector(`#${id}`) as HTMLInputElement; element.value = value; element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true })); return element; };

  it('routes recovery and reset through RouterOutlet without consuming query tokens and fails closed', async () => {
    await navigate('/app/recover'); expect(fixture.debugElement.query(By.directive(RecoverPage))).not.toBeNull();
    await navigate('/app/reset?token=secret'); expect(fixture.debugElement.query(By.directive(ResetPage))).not.toBeNull(); expect((fixture.debugElement.query(By.directive(ResetPage)).componentInstance as any).token.value).toBe('');
    await navigate('/app/not-a-route'); expect(TestBed.inject(Router).url).toBe('/app/login');
    expect(JSON.stringify(routes)).not.toContain('queryParams');
  });

  it('keeps recovery feedback neutral and shows only recovery instructions for every outcome', async () => {
    for (const error of [
      { error: { code: 'ACCOUNT_EXISTS', detail: 'leak' }, status: 400, statusText: 'Bad Request' },
      { error: new ProgressEvent('error'), status: 0, statusText: 'Unknown Error' },
      { error: { code: 'UNEXPECTED', traceId: 'secret' }, status: 500, statusText: 'Server Error' },
      { error: null, status: 202, statusText: 'Accepted' },
    ]) {
      await navigate('/app/recover'); input('recover-email', 'person@example.com');
      (fixture.nativeElement.querySelector('form') as HTMLFormElement).requestSubmit();
      const request = http.expectOne('/api/v1/auth/recover');
      if (error.status === 202) request.flush(null, error); else request.flush(error.error, error);
      await fixture.whenStable(); fixture.detectChanges();
      expect(TestBed.inject(Router).url).toBe('/app/recovery-email-sent');
      expect(fixture.debugElement.query(By.directive(RecoveryEmailSentPage))).not.toBeNull();
      expect(fixture.nativeElement.textContent).toContain('Recuperación de contraseña');
      expect(fixture.nativeElement.textContent).toContain('Si la dirección corresponde a una cuenta, recibirás un código para restablecer la contraseña.');
      expect(fixture.nativeElement.textContent).toContain('El código vence en 30 minutos. Si no encuentras el mensaje, revisa la carpeta de spam.');
      expect(fixture.nativeElement.querySelector('a[href="/app/reset"]')?.textContent?.trim()).toBe('Introducir código de recuperación');
      expect(fixture.nativeElement.querySelector('a[href="/app/recover"]')?.textContent?.trim()).toBe('Probar con otro correo');
      expect(fixture.nativeElement.querySelector('a[href="/app/login"]')?.textContent?.trim()).toBe('Volver a iniciar sesión');
      expect(fixture.nativeElement.querySelector('input[name="token"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('a[href="/app/verify"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('a[href="/app/resend-verification"]')).toBeNull();
      expect(fixture.nativeElement.textContent).not.toMatch(/verificar cuenta|código de verificación|reenviar.*verificación/i);
      expect(fixture.nativeElement.textContent).not.toMatch(/leak|secret|trace|backend|ACCOUNT_EXISTS|UNEXPECTED/i);
    }
  });

  it('validates reset fields, supports pasted tokens and show/hide controls, and guards duplicate submission', async () => {
    await navigate('/app/reset');
    expect(fixture.nativeElement.querySelector('[aria-live="polite"]')).toBeNull();
    input('reset-token', 'pasted-recovery-token'); input('reset-password', 'long-enough-password'); input('reset-confirm', 'different-password');
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).requestSubmit(); fixture.detectChanges();
    expect(http.match('/api/v1/auth/reset')).toHaveLength(0); expect(fixture.nativeElement.textContent).toContain('al menos 12 caracteres');
    const page = fixture.debugElement.query(By.directive(ResetPage)).componentInstance as any;
    page.token.setValue('pasted-recovery-token'); page.password.setValue('long-enough-password'); page.confirm.setValue('long-enough-password'); fixture.detectChanges();
    exerciseToggle('reset-password', 'contraseña');
    exerciseToggle('reset-confirm', 'confirmación de contraseña');

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    (fixture.nativeElement.querySelector('#reset-password') as HTMLInputElement).dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);
    form.requestSubmit(); fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).requestSubmit(); const requests = http.match('/api/v1/auth/reset'); expect(requests).toHaveLength(1);
    const request = requests[0]; expect(request.request.body).toEqual({ token: 'pasted-recovery-token', password: 'long-enough-password' });
    request.flush(null, { status: 204, statusText: 'No Content' }); await fixture.whenStable(); expect(TestBed.inject(Router).url).toBe('/app/login');
    expect(TestBed.inject(NotificationStore).notifications()[0].message).toBe('Contraseña actualizada. Ya puedes iniciar sesión.');
  });

  function exerciseToggle(id: string, subject: string): void {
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
      expect(http.match('/api/v1/auth/reset')).toHaveLength(0);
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
    activate(' ');
    expect(field.type).toBe('text');
    expect(toggle.getAttribute('aria-label')).toBe(`Ocultar ${subject}`);
  }

  it('keeps form semantics addressable and focuses invalid and API feedback', async () => {
    await navigate('/app/recover'); const recover = fixture.nativeElement as HTMLElement;
    expect(recover.querySelector('label[for="recover-email"]')).not.toBeNull(); expect(recover.querySelector('#recover-email')?.getAttribute('aria-describedby')).toContain('recover-email-error');
    (recover.querySelector('form') as HTMLFormElement).requestSubmit(); fixture.detectChanges(); expect(document.activeElement?.id).toBe('recover-email');
    await navigate('/app/reset'); const reset = fixture.nativeElement as HTMLElement;
    for (const inputElement of Array.from(reset.querySelectorAll('input'))) { expect(reset.querySelector(`label[for="${inputElement.id}"]`)).not.toBeNull(); for (const id of (inputElement.getAttribute('aria-describedby') ?? '').split(/\s+/)) if (id) expect(reset.querySelector(`#${id}`)).not.toBeNull(); }
    (reset.querySelector('form') as HTMLFormElement).requestSubmit(); fixture.detectChanges();
    expect(document.activeElement?.id).toBe('reset-token');
    input('reset-token', 'pasted'); input('reset-password', 'long-enough-password'); input('reset-confirm', 'long-enough-password');
    (reset.querySelector('form') as HTMLFormElement).requestSubmit(); http.expectOne('/api/v1/auth/reset').flush({ detail: 'secret', traceId: 'trace' }, { status: 400, statusText: 'Bad Request' }); fixture.detectChanges();
    expect(reset.querySelector('[role="alert"]')?.textContent).not.toMatch(/secret|trace/i); expect(document.activeElement?.id).toBe('reset-error');
  });
});
