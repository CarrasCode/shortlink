import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { DashboardLinkCreator } from './dashboard-link-creator';
import { RATE_LIMITED_CREATE_LINK_MESSAGE } from '../create-link/create-link-api';
import { NotificationStore } from '../../shared/notifications/notification-store';

describe('DashboardLinkCreator', () => {
  let fixture: ComponentFixture<DashboardLinkCreator>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardLinkCreator],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(DashboardLinkCreator);
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(NotificationStore).clear();
    fixture.detectChanges();
  });

  afterEach(() => {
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
