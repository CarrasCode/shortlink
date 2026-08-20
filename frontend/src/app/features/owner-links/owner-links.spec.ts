import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { OwnerLinksPage } from './owner-links-page';
import { SessionStore } from '../auth/session-store';

describe('owner dashboard', () => {
  let fixture: ComponentFixture<OwnerLinksPage>;
  let http: HttpTestingController;
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OwnerLinksPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'app/login', component: OwnerLinksPage }]),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(OwnerLinksPage);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });
  afterEach(() => http.verify());
  const page = () => fixture.nativeElement as HTMLElement;
  const data = { email: 'owner@example.com', emailVerified: true };
  const link = {
    code: 'Ab12cd34',
    alias: null,
    shortUrl: 'https://short.link/Ab12cd34',
    destination: 'https://example.com',
    createdAt: '2026-01-01T00:00:00Z',
    expiresAt: '2027-01-01T00:00:00Z',
    status: 'ACTIVE',
    deletedAt: null,
    restoreUntil: null,
  };

  it('loads the minimal profile and active links with exact relative requests', () => {
    http.expectOne('/api/v1/me').flush(data);
    const request = http.expectOne('/api/v1/me/links?filter=active&limit=20');
    expect(request.request.url).not.toMatch(/^https?:/);
    request.flush({ items: [link], nextCursor: 'opaque' });
    fixture.detectChanges();
    expect(page().textContent).toContain('owner@example.com');
    expect(page().textContent).toContain('https://short.link/Ab12cd34');
    expect(page().textContent).toContain('Created');
    expect(page().textContent).toContain('Expires');
    expect(page().textContent).not.toContain('2026-01-01T00:00:00Z');
    expect(page().textContent).not.toContain('ownerId');
  });

  it('displays a custom alias and its alias-aware public URL', () => {
    http.expectOne('/api/v1/me').flush(data);
    http.expectOne('/api/v1/me/links?filter=active&limit=20').flush({
      items: [{ ...link, alias: 'My-Story', shortUrl: 'https://short.link/r/My-Story' }],
      nextCursor: null,
    });
    fixture.detectChanges();
    expect(page().textContent).toContain('Alias');
    expect(page().textContent).toContain('My-Story');
    expect(page().textContent).toContain('https://short.link/r/My-Story');
  });

  it('filters, paginates opaque cursors, confirms delete, and restores deleted rows', async () => {
    http.expectOne('/api/v1/me').flush(data);
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: 'next' });
    fixture.detectChanges();
    (page().querySelector('button:not([data-action="restore"])') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(page().textContent).toContain('Delete link Ab12cd34?');
    (page().querySelector('.confirm button') as HTMLButtonElement).click();
    http
      .expectOne('/api/v1/me/links/Ab12cd34')
      .flush(null, { status: 204, statusText: 'No Content' });
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [], nextCursor: null });
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve));
    expect(page().querySelector('#dashboard-title')).toBe(document.activeElement);
    (page().querySelector('#filter') as HTMLSelectElement).value = 'expired';
    (page().querySelector('#filter') as HTMLSelectElement).dispatchEvent(new Event('change'));
    fixture.detectChanges();
    http
      .expectOne('/api/v1/me/links?filter=expired&limit=20')
      .flush({ items: [{ ...link, status: 'EXPIRED' }], nextCursor: null });
    fixture.detectChanges();
    expect(page().textContent).toContain('EXPIRED');
    (page().querySelector('#filter') as HTMLSelectElement).value = 'all';
    (page().querySelector('#filter') as HTMLSelectElement).dispatchEvent(new Event('change'));
    fixture.detectChanges();
    http.expectOne('/api/v1/me/links?filter=all&limit=20').flush({
      items: [
        {
          ...link,
          status: 'DELETED',
          deletedAt: '2026-01-02T00:00:00Z',
          restoreUntil: '2026-02-01T00:00:00Z',
        },
      ],
      nextCursor: null,
    });
    fixture.detectChanges();
    expect(page().textContent).toContain('Deleted');
    expect(page().textContent).toContain('Restore available until');
    const restore = page().querySelector('[data-action="restore"]') as HTMLButtonElement;
    expect(restore).not.toBeNull();
    restore.click();
    http
      .expectOne('/api/v1/me/links/Ab12cd34/restore')
      .flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/v1/me/links?filter=all&limit=20').flush({ items: [], nextCursor: null });
    fixture.detectChanges();
    expect(page().textContent).toContain('Link restored.');
    await new Promise((resolve) => setTimeout(resolve));
    expect(page().querySelector('#dashboard-title') as HTMLElement).toBe(document.activeElement);
  });

  it('announces non-session errors', () => {
    http.expectOne('/api/v1/me').flush(data);
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(page().querySelector('[role="alert"]')).not.toBeNull();
  });

  it('routes a lost session to sign in without storage', async () => {
    http.expectOne('/api/v1/me').flush(data);
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(Object.keys(localStorage)).toEqual([]);
    expect(Object.keys(sessionStorage)).toEqual([]);
    expect(TestBed.inject(SessionStore).state()).toBe('anonymous');
    expect(TestBed.inject(Router).url).toBe('/app/login');
  });

  it('keeps Previous disabled on the first populated page and follows cursor history', () => {
    http.expectOne('/api/v1/me').flush(data);
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: 'next' });
    fixture.detectChanges();
    const previous = () => page().querySelector('nav button') as HTMLButtonElement;
    expect(previous().disabled).toBe(true);
    (page().querySelector('nav button:last-child') as HTMLButtonElement).click();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20&cursor=next')
      .flush({ items: [{ ...link, code: 'Ef56gh78' }], nextCursor: null });
    fixture.detectChanges();
    expect(previous().disabled).toBe(false);
    previous().click();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: 'next' });
    fixture.detectChanges();
    expect(page().textContent).toContain('Ab12cd34');
  });
});
