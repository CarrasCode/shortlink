import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CreateLinkPage } from './create-link-page';
import { SessionStore } from '../auth/session-store';

describe('CreateLinkPage', () => {
  let fixture: ComponentFixture<CreateLinkPage>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CreateLinkPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(CreateLinkPage);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const response = (code: string, publicUrl = `${location.origin}/${code}`) => ({
    code,
    expiresAt: '2030-01-01T00:00:00Z',
    alias: null,
    publicUrl,
  });

  function submitAtFormBoundary(destination: string): void {
    const input = fixture.nativeElement.querySelector('#destination') as HTMLInputElement;
    input.value = destination;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  async function settleCompletionFocus(): Promise<void> {
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  it('submits a trimmed destination once and displays a same-origin result', async () => {
    submitAtFormBoundary('  https://example.com/story  ');
    const request = http.expectOne('/api/v1/links');
    expect(request.request.body).toEqual({ destination: 'https://example.com/story' });
    expect(fixture.nativeElement.textContent).toContain('Creating your short link');

    request.flush(response('abc123'));
    await settleCompletionFocus();
    expect(fixture.nativeElement.querySelector('.url').textContent).toContain('/abc123');
    expect(fixture.nativeElement.querySelector('.result')).not.toBeNull();
  });

  it('moves focus to the result region after asynchronous success rendering', async () => {
    submitAtFormBoundary('https://example.com/story');
    http.expectOne('/api/v1/links').flush(response('focus-success'));

    await settleCompletionFocus();

    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('.result'));
  });

  it('moves focus to the error region after asynchronous error rendering', async () => {
    submitAtFormBoundary('https://example.com/story');
    http
      .expectOne('/api/v1/links')
      .flush(
        { code: 'INVALID_DESTINATION', detail: 'internal detail' },
        { status: 400, statusText: 'Bad Request' },
      );

    await settleCompletionFocus();

    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('[role="alert"]'));
  });

  it('rejects blank input without making a request', () => {
    submitAtFormBoundary('   ');
    expect(fixture.nativeElement.textContent).toContain('Enter a destination URL.');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('blocks duplicate submits while pending and replaces the prior outcome on retry', () => {
    submitAtFormBoundary('https://example.com/one');
    const first = http.expectOne('/api/v1/links');
    submitAtFormBoundary('https://example.com/two');
    expect(() => http.expectOne('/api/v1/links')).toThrow();
    first.flush(response('first'));
    fixture.detectChanges();

    submitAtFormBoundary('https://example.com/two');
    expect(fixture.nativeElement.querySelector('.url')).toBeNull();
    const second = http.expectOne('/api/v1/links');
    second.flush(response('second'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('/second');
    expect(fixture.nativeElement.textContent).not.toContain('/first');
  });

  it.each([
    ['INVALID_DESTINATION', 'That destination is not valid.', 400],
    ['CODE_COLLISION_EXHAUSTED', 'available short code', 503],
    ['LINK_STORAGE_UNAVAILABLE', 'temporarily unavailable', 503],
  ])('maps Problem Details code %s to a safe message', (code, message, status) => {
    submitAtFormBoundary('https://example.com/story');
    http
      .expectOne('/api/v1/links')
      .flush(
        { code, detail: 'database password', traceId: 'secret-trace' },
        { status, statusText: 'Failure' },
      );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(message);
    expect(fixture.nativeElement.textContent).not.toContain('database password');
    expect(fixture.nativeElement.textContent).not.toContain('secret-trace');
  });

  it.each([
    ['network failure', undefined, { status: 0, statusText: 'Unknown Error' }],
    ['malformed response', {}, { status: 201, statusText: 'Created' }],
    ['missing code', { code: '  ' }, { status: 201, statusText: 'Created' }],
    ['invalid code', { code: 42 }, { status: 201, statusText: 'Created' }],
    [
      'unsafe public URL',
      { code: 'abc12345', publicUrl: 'javascript:alert(1)' },
      { status: 201, statusText: 'Created' },
    ],
    [
      'unknown Problem Details',
      { code: 'NOT_KNOWN', detail: 'secret' },
      { status: 400, statusText: 'Bad Request' },
    ],
    ['unexpected status', { message: 'secret' }, { status: 418, statusText: "I'm a teapot" }],
  ])('uses the generic safe message for %s', (_case, body, response) => {
    submitAtFormBoundary('https://example.com/story');
    const request = http.expectOne('/api/v1/links');
    if (body === undefined) {
      request.error(new ProgressEvent('error'));
    } else {
      request.flush(body, response);
    }
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('could not create');
    expect(fixture.nativeElement.textContent).not.toContain('secret');
  });

  it('supports Enter at the user boundary', () => {
    const input = fixture.nativeElement.querySelector('#destination') as HTMLInputElement;
    input.value = 'https://example.com/enter';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    expect(http.expectOne('/api/v1/links').request.body).toEqual({
      destination: 'https://example.com/enter',
    });
  });

  it('shows successful Copy feedback and clears it on retry', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    submitAtFormBoundary('https://example.com/story');
    http.expectOne('/api/v1/links').flush(response('copy-me'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.copy') as HTMLButtonElement).click();
    await Promise.resolve();
    fixture.detectChanges();
    expect(writeText).toHaveBeenCalledWith(`${location.origin}/copy-me`);
    expect(fixture.nativeElement.textContent).toContain('Copied to your clipboard');
    submitAtFormBoundary('https://example.com/retry');
    expect(fixture.nativeElement.textContent).not.toContain('Copied to your clipboard');
    http.expectOne('/api/v1/links');
  });

  it('keeps the result available when clipboard access fails', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error()) },
    });
    submitAtFormBoundary('https://example.com/story');
    http.expectOne('/api/v1/links').flush(response('copy-me'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.copy') as HTMLButtonElement).click();
    await Promise.resolve();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.url')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('manually');
  });

  it('exposes keyboard-operable controls, focus targets, live regions, and wrapping result markup', () => {
    const form = fixture.nativeElement.querySelector('form');
    const input = fixture.nativeElement.querySelector('#destination');
    const submit = fixture.nativeElement.querySelector('button[type="submit"]');
    expect(form).not.toBeNull();
    expect(input.getAttribute('aria-describedby')).toBeNull();
    expect(submit.disabled).toBe(false);
    submitAtFormBoundary('https://example.com/story');
    http.expectOne('/api/v1/links').flush(response('wrap-me'));
    fixture.detectChanges();
    const result = fixture.nativeElement.querySelector('.result');
    expect(result.getAttribute('tabindex')).toBe('-1');
    expect(result.getAttribute('aria-live')).toBe('polite');
    expect(fixture.nativeElement.querySelector('.url').textContent).toContain('/wrap-me');
    expect(fixture.nativeElement.querySelector('.copy').type).toBe('button');
  });

  it('shows and submits the exact alias only for an active verified session', async () => {
    expect(fixture.nativeElement.querySelector('#alias')).toBeNull();
    TestBed.inject(SessionStore).state.set('active');
    fixture.detectChanges();
    const alias = fixture.nativeElement.querySelector('#alias') as HTMLInputElement;
    alias.value = 'My-Story';
    alias.dispatchEvent(new Event('input', { bubbles: true }));

    submitAtFormBoundary('https://example.com/story');
    const request = http.expectOne('/api/v1/links');
    expect(request.request.body).toEqual({
      destination: 'https://example.com/story',
      alias: 'My-Story',
    });
    request.flush({ ...response('Ab12cd34', `${location.origin}/r/My-Story`), alias: 'My-Story' });
    await settleCompletionFocus();
    expect(fixture.nativeElement.querySelector('.url').textContent).toContain('/r/My-Story');
  });

  it.each([
    ['ALIAS_INVALID_FORMAT', '3 to 32', 400],
    ['ALIAS_STRUCTURALLY_FORBIDDEN', 'cannot be used', 422],
    ['ALIAS_RESERVED', 'cannot be used', 422],
    ['ALIAS_CANONICAL_CONFLICT', 'unavailable', 409],
    ['ALIAS_PERSISTENCE_UNAVAILABLE', 'temporarily unavailable', 503],
    ['ALIAS_PERSISTENCE_FAILURE', 'could not create', 500],
  ])('maps alias Problem Details code %s safely', (code, message, status) => {
    submitAtFormBoundary('https://example.com/story');
    http
      .expectOne('/api/v1/links')
      .flush(
        { code, detail: 'reservation owner secret', traceId: 'internal' },
        { status, statusText: 'Failure' },
      );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain(message);
    expect(fixture.nativeElement.textContent).not.toContain('reservation owner secret');
  });
});
