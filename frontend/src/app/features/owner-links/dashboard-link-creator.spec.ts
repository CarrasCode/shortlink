import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { gsap } from 'gsap';

import { DashboardLinkCreator } from './dashboard-link-creator';
import { RATE_LIMITED_CREATE_LINK_MESSAGE } from '../create-link/create-link-api';
import { CUTTER_GSAP_LOADER, CUTTER_REDUCED_MOTION } from '../create-link/cutting-scissors';
import { NotificationStore } from '../../shared/notifications/notification-store';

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
    TestBed.inject(NotificationStore).clear();
    fixture.detectChanges();
  });

  afterEach(() => {
    gsap.globalTimeline.clear();
    TestBed.inject(NotificationStore).clear();
    http.verify();
  });

  it('preserves both fields, announces one generic message, and blocks retries during a bounded wait', () => {
    setValue('#dashboard-destination', 'https://example.com/story');
    setValue('#dashboard-alias', 'my-story');
    submit();
    http
      .expectOne('/api/v1/links')
      .flush(
        { code: 'LINK_CREATION_RATE_LIMITED', detail: 'account quota', traceId: 'private' },
        { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '30' } },
      );
    fixture.detectChanges();

    expect(value('#dashboard-destination')).toBe('https://example.com/story');
    expect(value('#dashboard-alias')).toBe('my-story');
    expect(fixture.nativeElement.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
      RATE_LIMITED_CREATE_LINK_MESSAGE,
    );
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(true);
    expect(fixture.nativeElement.textContent).not.toContain('account quota');

    submit();
    http.expectNone('/api/v1/links');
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
    const input = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function value(selector: string): string {
    return (fixture.nativeElement.querySelector(selector) as HTMLInputElement).value;
  }
});
