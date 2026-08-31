import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { gsap } from 'gsap';

import { DashboardLinkCreator } from './dashboard-link-creator';
import { RATE_LIMITED_CREATE_LINK_MESSAGE } from '../create-link/create-link-api';
import { CUTTER_GSAP_LOADER, CUTTER_REDUCED_MOTION } from '../create-link/cutting-scissors';
import { NotificationStore } from '../../shared/notifications/notification-store';
import { SessionStore } from '../auth/session-store';

describe('DashboardLinkCreator', () => {
  let fixture: ComponentFixture<DashboardLinkCreator>;
  let http: HttpTestingController;
  let gsapLoader: ReturnType<typeof vi.fn>;
  let reducedMotion: boolean;

  beforeEach(async () => {
    gsap.globalTimeline.timeScale(100);
    gsapLoader = vi.fn(() => Promise.resolve(gsap));
    reducedMotion = true;
    await TestBed.configureTestingModule({
      imports: [DashboardLinkCreator],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: CUTTER_REDUCED_MOTION, useFactory: () => () => reducedMotion },
        { provide: CUTTER_GSAP_LOADER, useFactory: () => gsapLoader },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DashboardLinkCreator);
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionStore).state.set('active');
    TestBed.inject(NotificationStore).clear();
    fixture.detectChanges();
  });

  afterEach(() => {
    gsap.globalTimeline.clear();
    TestBed.inject(NotificationStore).clear();
    http.verify();
  });

  it('uses the shared accessible options component and starts collapsed', () => {
    const options = fixture.nativeElement.querySelector('app-advanced-link-options');
    const toggle = options.querySelector('.advanced-toggle') as HTMLButtonElement;
    const region = options.querySelector('#dashboard-link-advanced') as HTMLElement;

    expect(options).not.toBeNull();
    expect(toggle.textContent).toContain('Opciones avanzadas');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe('dashboard-link-advanced');
    expect(region.getAttribute('aria-hidden')).toBe('true');
    expect(region.hasAttribute('inert')).toBe(true);

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(options.querySelector('#dashboard-link-advanced')).toBe(region);
    expect(region.hasAttribute('aria-hidden')).toBe(false);
    expect(region.hasAttribute('inert')).toBe(false);
    expect(options.querySelector('#dashboard-link-advanced-expiration')).not.toBeNull();
  });

  it('removes and clears advanced values when the dashboard session becomes anonymous', () => {
    setValue('#dashboard-link-advanced-alias', 'private-alias');
    setValue('#dashboard-link-advanced-expiration', 'NEVER');

    TestBed.inject(SessionStore).markAnonymous('security');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-advanced-link-options')).toBeNull();
    setValue('#dashboard-destination', 'https://example.com/anonymous');
    submit();
    http.expectNone('/api/v1/links');

    TestBed.inject(SessionStore).state.set('active');
    fixture.detectChanges();
    expect(
      (fixture.nativeElement.querySelector('.advanced-toggle') as HTMLButtonElement).getAttribute(
        'aria-expanded',
      ),
    ).toBe('false');
    expect(value('#dashboard-link-advanced-alias')).toBe('');
    expect(value('#dashboard-link-advanced-expiration')).toBe('THIRTY_DAYS');
  });

  it('preserves both fields, announces one generic message, and blocks retries during a bounded wait', () => {
    expect(value('#dashboard-link-advanced-expiration')).toBe('THIRTY_DAYS');
    setValue('#dashboard-destination', 'https://example.com/story');
    setValue('#dashboard-link-advanced-alias', 'my-story');
    setValue('#dashboard-link-advanced-expiration', 'NINETY_DAYS');
    submit();
    http
      .expectOne('/api/v1/links')
      .flush(
        { code: 'LINK_CREATION_RATE_LIMITED', detail: 'account quota', traceId: 'private' },
        { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '30' } },
      );
    fixture.detectChanges();

    expect(value('#dashboard-destination')).toBe('https://example.com/story');
    expect(value('#dashboard-link-advanced-alias')).toBe('my-story');
    expect(value('#dashboard-link-advanced-expiration')).toBe('NINETY_DAYS');
    expect(fixture.nativeElement.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      RATE_LIMITED_CREATE_LINK_MESSAGE,
    );
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(true);
    expect(fixture.nativeElement.textContent).not.toContain('account quota');

    submit();
    http.expectNone('/api/v1/links');
  });

  it.each(['ONE_DAY', 'SEVEN_DAYS', 'THIRTY_DAYS', 'NINETY_DAYS', 'NEVER'])(
    'submits the allowlisted %s expiration policy',
    (expirationPolicy) => {
      setValue('#dashboard-destination', 'https://example.com/story');
      setValue('#dashboard-link-advanced-expiration', expirationPolicy);

      submit();

      expect(http.expectOne('/api/v1/links').request.body).toEqual({
        destination: 'https://example.com/story',
        expirationPolicy,
      });
    },
  );

  it('renders a permanent creation response with a null expiry', async () => {
    setValue('#dashboard-destination', 'https://example.com/permanent');
    setValue('#dashboard-link-advanced-expiration', 'NEVER');

    submit();
    http.expectOne('/api/v1/links').flush({
      code: 'Permanent',
      alias: null,
      expiresAt: null,
      publicUrl: 'https://short.link/Permanent',
    });
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve));

    expect(fixture.nativeElement.querySelector('app-created-link-result')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('https://short.link/Permanent');
  });

  it.each([undefined, '-1', 'unsafe'])(
    'does not disable or retry automatically for %s',
    (retryAfter) => {
      setValue('#dashboard-destination', 'https://example.com/story');
      submit();
      http.expectOne('/api/v1/links').flush(
        { code: 'LINK_CREATION_RATE_LIMITED' },
        {
          status: 429,
          statusText: 'Too Many Requests',
          headers: retryAfter === undefined ? undefined : { 'Retry-After': retryAfter },
        },
      );
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(false);
      expect(fixture.nativeElement.querySelectorAll('[role="alert"]')).toHaveLength(1);
    },
  );

  it('keeps the cutter out of dashboard layout until submission', () => {
    const stage = fixture.nativeElement.querySelector('.cutting-stage') as HTMLElement;
    const toggle = fixture.nativeElement.querySelector('.cut-sound-toggle') as HTMLButtonElement;
    expect(getComputedStyle(stage).display).not.toBe('none');
    expect(stage.getBoundingClientRect().height).toBe(0);
    expect(getComputedStyle(fixture.nativeElement.querySelector('.cut-track')).display).toBe(
      'none',
    );
    expect(getComputedStyle(toggle).display).toBe('grid');
    expect(toggle.getAttribute('aria-label')).toBe('Sonido de corte activado');

    setValue('#dashboard-destination', 'https://example.com/dashboard/path');
    submit();

    expect(getComputedStyle(stage).display).not.toBe('none');
    expect(getComputedStyle(fixture.nativeElement.querySelector('.cut-track')).display).not.toBe(
      'none',
    );
    expect(fixture.nativeElement.querySelectorAll('.url-piece')).toHaveLength(2);
    http.expectOne('/api/v1/links');
  });

  it('routes dashboard destination focus and paste through one warm-up', () => {
    reducedMotion = false;
    const input = fixture.nativeElement.querySelector('#dashboard-destination') as HTMLInputElement;

    input.dispatchEvent(new FocusEvent('focus'));
    input.dispatchEvent(new Event('paste'));

    expect(gsapLoader).toHaveBeenCalledOnce();
  });

  function submit(): void {
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    fixture.detectChanges();
  }

  function setValue(selector: string, value: string): void {
    ensureAdvancedOptionsOpen(selector);
    const input = fixture.nativeElement.querySelector(selector) as
      HTMLInputElement | HTMLSelectElement;
    input.value = value;
    input.dispatchEvent(
      new Event(input instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }),
    );
    fixture.detectChanges();
  }

  function value(selector: string): string {
    ensureAdvancedOptionsOpen(selector);
    return (fixture.nativeElement.querySelector(selector) as HTMLInputElement).value;
  }

  function ensureAdvancedOptionsOpen(selector: string): void {
    if (!selector.startsWith('#dashboard-link-advanced-')) return;
    const toggle = fixture.nativeElement.querySelector('.advanced-toggle') as HTMLButtonElement;
    if (toggle.getAttribute('aria-expanded') === 'false') {
      toggle.click();
      fixture.detectChanges();
    }
  }
});
