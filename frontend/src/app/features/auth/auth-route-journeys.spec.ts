import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { routes } from '../../app.routes';
import { RegisterPage } from './register-page';
import { LoginPage } from './login-page';
import { SessionStore } from './session-store';
import { VerifyPage } from './verify-page';
import { LogoutSessionPage } from './logout-session-page';

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class JourneyHost {}

describe('RouterOutlet-backed authentication journeys', () => {
  let http: HttpTestingController; let fixture: ComponentFixture<JourneyHost>;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [JourneyHost], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)] }).compileComponents();
    http = TestBed.inject(HttpTestingController); fixture = TestBed.createComponent(JourneyHost); fixture.detectChanges();
    TestBed.inject(SessionStore).markAnonymous();
  });
  afterEach(() => http.verify());
  const input = (fixture: ComponentFixture<JourneyHost>, name: string, value: string) => {
    const element = fixture.nativeElement.querySelector(`[name="${name}"]`) as HTMLInputElement; element.value = value;
    element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true }));
  };

  it('registers through the component and navigates to check email', async () => {
    const router = TestBed.inject(Router); await router.navigateByUrl('/app/register'); fixture.detectChanges();
    const page = fixture.debugElement.query(By.directive(RegisterPage)).componentInstance as any;
    page.email.setValue('person@example.com'); page.password.setValue('long-enough-password'); page.confirm.setValue('long-enough-password');
    fixture.detectChanges();
    page.submit();
    http.expectOne('/api/v1/auth/register').flush(null, { status: 202, statusText: 'Accepted' }); await fixture.whenStable();
    expect(router.url).toBe('/app/check-email');
  });

  it('resends through the component and navigates to check email', async () => {
    const router = TestBed.inject(Router); await router.navigateByUrl('/app/resend-verification'); fixture.detectChanges(); input(fixture, 'email', 'person@example.com'); fixture.detectChanges();
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).requestSubmit();
    http.expectOne('/api/v1/auth/resend-verification').flush(null, { status: 202, statusText: 'Accepted' }); await fixture.whenStable();
    expect(router.url).toBe('/app/check-email'); expect(document.activeElement?.id).toBe('check-email-heading');
  });

  it('uses check-email component links to reach verify and resend', async () => {
    const router = TestBed.inject(Router); await router.navigateByUrl('/app/check-email'); fixture.detectChanges();
    (fixture.nativeElement.querySelector('a[href="/app/verify"]') as HTMLAnchorElement).click(); await fixture.whenStable();
    expect(router.url).toBe('/app/verify');
    await router.navigateByUrl('/app/check-email'); fixture.detectChanges();
    (fixture.nativeElement.querySelector('a[href="/app/resend-verification"]') as HTMLAnchorElement).click(); await fixture.whenStable();
    expect(router.url).toBe('/app/resend-verification');
  });

  it('exposes password recovery and registration from login without exposing resend', async () => {
    const router = TestBed.inject(Router); await router.navigateByUrl('/app/login'); fixture.detectChanges();
    const recovery = fixture.nativeElement.querySelector('a[href="/app/recover"]') as HTMLAnchorElement;
    const register = fixture.nativeElement.querySelector('a[href="/app/register"]') as HTMLAnchorElement;
    expect(recovery.textContent?.trim()).toBe('¿Olvidaste tu contraseña?');
    expect(register.textContent?.trim()).toBe('Crear una cuenta');
    expect(fixture.nativeElement.querySelector('a[href="/app/resend-verification"]')).toBeNull();
    recovery.click(); await fixture.whenStable();
    expect(router.url).toBe('/app/recover');
    await router.navigateByUrl('/app/login'); fixture.detectChanges();
    (fixture.nativeElement.querySelector('a[href="/app/register"]') as HTMLAnchorElement).click(); await fixture.whenStable();
    expect(router.url).toBe('/app/register');
  });

  it('logs in, activates binary session, and navigates to root', async () => {
    const router = TestBed.inject(Router); await router.navigateByUrl('/app/login'); fixture.detectChanges(); input(fixture, 'email', 'person@example.com'); input(fixture, 'password', 'long-enough-password'); fixture.detectChanges();
    (fixture.debugElement.query(By.directive(LoginPage)).componentInstance as any).submit();
    http.expectOne('/api/v1/auth/login').flush(null, { status: 204, statusText: 'No Content' }); await fixture.whenStable();
    expect(TestBed.inject(SessionStore).state()).toBe('active'); expect(router.url).toBe('/');
  });

  it('navigates a password-validated unverified account to manual verification', async () => {
    const router = TestBed.inject(Router); await router.navigateByUrl('/app/login'); fixture.detectChanges(); input(fixture, 'email', 'person@example.com'); input(fixture, 'password', 'long-enough-password'); fixture.detectChanges();
    (fixture.debugElement.query(By.directive(LoginPage)).componentInstance as any).submit();
    http.expectOne('/api/v1/auth/login').flush({ code: 'EMAIL_VERIFICATION_REQUIRED' }, { status: 401, statusText: 'Unauthorized' }); await fixture.whenStable(); fixture.detectChanges();
    expect(TestBed.inject(SessionStore).state()).toBe('anonymous'); expect(router.url).toBe('/app/verify');
    expect(fixture.nativeElement.textContent).toContain('Tu cuenta todavía no está verificada. Introduce el código que te enviamos por correo.');
    const resend = fixture.nativeElement.querySelector('a[href="/app/resend-verification"]') as HTMLAnchorElement;
    expect(resend.textContent?.trim()).toBe('¿No recibiste el código? Reenviar correo de verificación');
  });

  it('confirms logout through the session page and renders anonymous status', async () => {
    const router = TestBed.inject(Router);
    TestBed.inject(SessionStore).markActive();
    await router.navigateByUrl('/app/logout'); fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(LogoutSessionPage))).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Tu sesión está activa.');
    expect(fixture.nativeElement.querySelector('button')?.textContent).toContain('Cerrar sesión');
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    expect(TestBed.inject(SessionStore).state()).toBe('anonymous');
    fixture.detectChanges();
    const pendingStatus = fixture.nativeElement.querySelector('[role="status"]') as HTMLElement;
    expect(pendingStatus).not.toBeNull();
    expect(pendingStatus.textContent).toContain('Cerrando sesión');
    http.expectOne('/api/v1/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable(); fixture.detectChanges();
    expect(TestBed.inject(SessionStore).state()).toBe('anonymous');
    expect(fixture.nativeElement.textContent).toContain('La sesión está cerrada.');
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();
  });

  it('renders degraded logout with one bounded retry through RouterOutlet', async () => {
    const router = TestBed.inject(Router);
    const store = TestBed.inject(SessionStore);
    store.markActive();
    await router.navigateByUrl('/app/logout'); fixture.detectChanges();
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    expect(store.state()).toBe('anonymous');
    http.expectOne('/api/v1/auth/logout').flush(null, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable(); fixture.detectChanges();
    expect(store.logoutState()).toBe('degraded');
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('no pudimos confirmar');
    expect(fixture.nativeElement.querySelector('button')?.textContent).toContain('Intentar de nuevo');
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    http.expectOne('/api/v1/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable(); fixture.detectChanges();
    expect(store.logoutState()).toBe('confirmed');
    expect(fixture.nativeElement.querySelector('[role="status"]')).not.toBeNull();
  });

  it('verifies only the pasted token and navigates to login', async () => {
    const router = TestBed.inject(Router); await router.navigateByUrl('/app/verify'); fixture.detectChanges(); input(fixture, 'token', 'pasted-token'); fixture.detectChanges();
    const page = fixture.debugElement.query(By.directive(VerifyPage)).componentInstance as any; page.token.setValue('pasted-token');
    page.submit();
    const request = http.expectOne('/api/v1/auth/verify'); expect(request.request.body).toEqual({ token: 'pasted-token' });
    request.flush(null, { status: 204, statusText: 'No Content' }); await fixture.whenStable(); expect(router.url).toBe('/app/login');
  });
});
