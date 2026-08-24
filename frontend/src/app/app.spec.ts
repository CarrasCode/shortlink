import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { App } from './app';
import { SessionStore } from './features/auth/session-store';
import { NotificationStore } from './shared/notifications/notification-store';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    TestBed.inject(NotificationStore).clear();
  });

  afterEach(() => TestBed.inject(NotificationStore).clear());

  it('renders the application shell and routing outlet', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.brand')?.textContent).toContain('curtu.');
    expect(compiled.querySelector('main router-outlet')).not.toBeNull();
  });

  it('renders anonymous and active shell controls without profile data', () => {
    const fixture = TestBed.createComponent(App);
    const store = TestBed.inject(SessionStore);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/app/login"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Cerrar sesión');

    store.markActive();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/app/logout"]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Sesión activa');
    expect(fixture.nativeElement.textContent).not.toMatch(/email|profile|owner/i);
  });

  it('renders neutral security alert semantics after a revoked startup transition', async () => {
    document.cookie = 'XSRF-TOKEN=test-cookie';
    const fixture = TestBed.createComponent(App);
    const store = TestBed.inject(SessionStore);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const bootstrap = store.bootstrap();
    http
      .expectOne('/api/v1/auth/refresh')
      .flush(
        { code: 'AUTHENTICATION_FAILED', detail: 'private detail' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await bootstrap;
    fixture.detectChanges();
    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert).not.toBeNull();
    expect(alert.textContent).toContain('No pudimos restaurar tu sesión');
    expect(alert.textContent).not.toContain('private detail');
    store.markActive();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain(
      'Sesión activa',
    );
  });

  it('keeps an absent-cookie anonymous authentication failure generic without a security notice', async () => {
    document.cookie = 'XSRF-TOKEN=; Max-Age=0; path=/';
    const fixture = TestBed.createComponent(App);
    const store = TestBed.inject(SessionStore);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    const bootstrap = store.bootstrap();
    http
      .expectOne('/api/v1/auth/refresh')
      .flush({ code: 'AUTHENTICATION_FAILED' }, { status: 401, statusText: 'Unauthorized' });
    await bootstrap;
    fixture.detectChanges();
    expect(store.securityNotice()).toBe(false);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });

  it('keeps a dismissed security event hidden until a later security transition', () => {
    const fixture = TestBed.createComponent(App);
    const session = TestBed.inject(SessionStore);
    const notifications = TestBed.inject(NotificationStore);
    fixture.detectChanges();

    session.markAnonymous('security');
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('No pudimos restaurar tu sesión');
    expect(notifications.notifications()).toHaveLength(1);
    expect(notifications.notifications()[0].persistent).toBe(true);
    const firstNoticeId = notifications.notifications()[0].id;

    (alert.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(notifications.notifications()).toHaveLength(0);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();

    session.markActive();
    fixture.detectChanges();
    session.markAnonymous('security');
    fixture.detectChanges();
    expect(notifications.notifications()).toHaveLength(1);
    expect(notifications.notifications()[0].id).not.toBe(firstNoticeId);

    session.markActive();
    fixture.detectChanges();
    expect(notifications.notifications()).toHaveLength(0);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });
});
