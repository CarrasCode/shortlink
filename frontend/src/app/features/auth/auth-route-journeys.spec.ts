import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { routes } from '../../app.routes';
import { RegisterPage } from './register-page';
import { SessionStore } from './session-store';
import { VerifyPage } from './verify-page';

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
    page.email = 'person@example.com'; page.password = 'long-enough-password'; page.confirmation = 'long-enough-password';
    fixture.detectChanges();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true }));
    http.expectOne('/api/v1/auth/register').flush(null, { status: 202, statusText: 'Accepted' }); await fixture.whenStable();
    expect(router.url).toBe('/app/check-email');
  });

  it('resends through the component and navigates to check email', async () => {
    const router = TestBed.inject(Router); await router.navigateByUrl('/app/resend-verification'); fixture.detectChanges(); input(fixture, 'email', 'person@example.com'); fixture.detectChanges();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true }));
    http.expectOne('/api/v1/auth/resend-verification').flush(null, { status: 202, statusText: 'Accepted' }); await fixture.whenStable();
    expect(router.url).toBe('/app/check-email');
  });

  it('uses check-email component links to reach verify and resend', async () => {
    const router = TestBed.inject(Router); await router.navigateByUrl('/app/check-email'); fixture.detectChanges();
    (fixture.nativeElement.querySelector('a[href="/app/verify"]') as HTMLAnchorElement).click(); await fixture.whenStable();
    expect(router.url).toBe('/app/verify');
    await router.navigateByUrl('/app/check-email'); fixture.detectChanges();
    (fixture.nativeElement.querySelector('a[href="/app/resend-verification"]') as HTMLAnchorElement).click(); await fixture.whenStable();
    expect(router.url).toBe('/app/resend-verification');
  });

  it('logs in, activates binary session, and navigates to root', async () => {
    const router = TestBed.inject(Router); await router.navigateByUrl('/app/login'); fixture.detectChanges(); input(fixture, 'email', 'person@example.com'); input(fixture, 'password', 'long-enough-password'); fixture.detectChanges();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true }));
    http.expectOne('/api/v1/auth/login').flush(null, { status: 204, statusText: 'No Content' }); await fixture.whenStable();
    expect(TestBed.inject(SessionStore).state()).toBe('active'); expect(router.url).toBe('/');
  });

  it('verifies only the pasted token and navigates to login', async () => {
    const router = TestBed.inject(Router); await router.navigateByUrl('/app/verify'); fixture.detectChanges(); input(fixture, 'token', 'pasted-token'); fixture.detectChanges();
    const page = fixture.debugElement.query(By.directive(VerifyPage)).componentInstance as any; page.token = 'pasted-token';
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true }));
    const request = http.expectOne('/api/v1/auth/verify'); expect(request.request.body).toEqual({ token: 'pasted-token' });
    request.flush(null, { status: 204, statusText: 'No Content' }); await fixture.whenStable(); expect(router.url).toBe('/app/login');
  });
});
