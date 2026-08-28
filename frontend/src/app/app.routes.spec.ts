import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { RouterOutlet, Router } from '@angular/router';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { routes } from './app.routes';
import { SessionStore } from './features/auth/session-store';

@Component({ imports: [RouterOutlet], template: '<router-outlet />' })
class RouteHost {}

describe('application routes', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RouteHost],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
    }).compileComponents();
    TestBed.inject(SessionStore).markAnonymous();
  });

  it('renders root, redirects app, and preserves explicit auth destinations', async () => {
    const fixture = TestBed.createComponent(RouteHost);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/');
    expect(fixture.nativeElement.textContent).toContain('Enlaces largos. Curtu los deja cortos.');
    await router.navigateByUrl('/app');
    expect(router.url).toBe('/app/login');
    expect(fixture.nativeElement.textContent).toContain('Iniciar sesión');
    await router.navigateByUrl('/app/privacidad');
    expect(router.url).toBe('/app/privacidad');
    expect(fixture.nativeElement.textContent).toContain('Política de privacidad');
    expect(fixture.nativeElement.textContent).toContain('Contabo');
    expect(fixture.nativeElement.textContent).toContain('Fastmail');
    TestBed.inject(HttpTestingController).verify();
    for (const [url, text] of [
      ['/app/register', 'Crear una cuenta'],
      ['/app/check-email', 'Revisa tu correo'],
      ['/app/verify', 'Verificar la cuenta'],
      ['/app/resend-verification', 'Reenviar verificación'],
    ] as const) {
      await router.navigateByUrl(url);
      expect(fixture.nativeElement.textContent).toContain(text);
    }
  });

  it('forces anonymous unknown application paths to login and redirects active unknown paths', async () => {
    const fixture = TestBed.createComponent(RouteHost);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/app/missing');
    expect(router.url).toBe('/app/login');
    TestBed.inject(SessionStore).markActive();
    await router.navigateByUrl('/app/missing-again');
    await fixture.whenStable();
    expect(router.url).toBe('/app/login');
  });

  it('does not configure verification token consumption from the URL', () => {
    expect(JSON.stringify(routes)).not.toContain('queryParams');
  });

  it('protects the dashboard with the binary session guard', async () => {
    const fixture = TestBed.createComponent(RouteHost);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/dashboard');
    expect(router.url).toBe('/app/login');
    TestBed.inject(SessionStore).markActive();
    await router.navigateByUrl('/dashboard');
    fixture.detectChanges();
    await fixture.whenStable();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/me').flush({ email: 'owner@example.com', emailVerified: true });
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [], nextCursor: null });
    fixture.detectChanges();
    expect(router.url).toBe('/dashboard');
  });
});
