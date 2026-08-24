import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { OwnerLinksPage } from './owner-links-page';
import { SessionStore } from '../auth/session-store';
import { NotificationStore } from '../../shared/notifications/notification-store';
import { Analytics } from './owner-links-api';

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
    TestBed.inject(NotificationStore).clear();
    fixture.detectChanges();
  });
  afterEach(() => {
    TestBed.inject(NotificationStore).clear();
    http.match('/api/v1/me/analytics').forEach((request) => request.flush(globalAnalytics));
    http.verify();
  });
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
  const globalAnalytics: Analytics = {
    lifetimeTotal: 12,
    daily: [{ date: '2026-01-02', count: 4 }],
    countries: { US: 8, Other: 3, Unknown: 1 },
    botTotals: { BOT_IDENTIFIED: 2, NOT_IDENTIFIED_AS_BOT: 10 },
    retentionStart: '2025-01-03',
    dataAsOf: '2026-01-02T12:00:00Z',
    stale: false,
  };

  it('loads the minimal profile and active links with exact relative requests', () => {
    http.expectOne('/api/v1/me').flush(data);
    const request = http.expectOne('/api/v1/me/links?filter=active&limit=20');
    expect(request.request.url).not.toMatch(/^https?:/);
    request.flush({ items: [link], nextCursor: 'opaque' });
    fixture.detectChanges();
    expect(page().textContent).toContain('owner@example.com');
    expect(page().textContent).toContain('https://short.link/Ab12cd34');
    expect(page().textContent).toContain('Creado');
    expect(page().textContent).toContain('Expira');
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
    expect(page().textContent).toContain('¿Quieres eliminar el enlace Ab12cd34?');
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
    expect(notificationMessages()).toContain('Enlace eliminado.');
    (page().querySelector('#filter') as HTMLSelectElement).value = 'expired';
    (page().querySelector('#filter') as HTMLSelectElement).dispatchEvent(new Event('change'));
    fixture.detectChanges();
    http
      .expectOne('/api/v1/me/links?filter=expired&limit=20')
      .flush({ items: [{ ...link, status: 'EXPIRED' }], nextCursor: null });
    fixture.detectChanges();
    expect(page().textContent).toContain('EXPIRADO');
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
    expect(page().textContent).toContain('Eliminado');
    expect(page().textContent).toContain('Restauración disponible hasta');
    const restore = page().querySelector('[data-action="restore"]') as HTMLButtonElement;
    expect(restore).not.toBeNull();
    restore.click();
    http
      .expectOne('/api/v1/me/links/Ab12cd34/restore')
      .flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne('/api/v1/me/links?filter=all&limit=20').flush({ items: [], nextCursor: null });
    fixture.detectChanges();
    expect(notificationMessages()).toContain('Enlace restaurado.');
    expect(page().textContent).not.toContain('Enlace restaurado.');
    await new Promise((resolve) => setTimeout(resolve));
    expect(page().querySelector('#dashboard-title') as HTMLElement).toBe(document.activeElement);
  });

  it('announces non-session errors', () => {
    http.expectOne('/api/v1/me').flush(data);
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(page().querySelector('[role="alert"]')?.textContent).toContain(
      'No pudimos cargar tus enlaces',
    );
    expect(notificationMessages()).toEqual([]);
  });

  it.each([
    ['delete', 'No pudimos eliminar el enlace. Inténtalo de nuevo.'],
    ['restore', 'No pudimos restaurar el enlace. Inténtalo de nuevo.'],
  ])('reports %s mutation failures with an operation-specific toast', (operation, message) => {
    http.expectOne('/api/v1/me').flush(data);
    http.expectOne('/api/v1/me/links?filter=active&limit=20').flush({
      items: [
        operation === 'restore'
          ? {
              ...link,
              status: 'DELETED',
              deletedAt: '2026-01-02T00:00:00Z',
              restoreUntil: '2026-02-01T00:00:00Z',
            }
          : link,
      ],
      nextCursor: null,
    });
    fixture.detectChanges();

    if (operation === 'delete') {
      (page().querySelector('.actions .secondary') as HTMLButtonElement).click();
      fixture.detectChanges();
      (page().querySelector('.confirm button') as HTMLButtonElement).click();
      http
        .expectOne('/api/v1/me/links/Ab12cd34')
        .flush({}, { status: 503, statusText: 'Unavailable' });
    } else {
      (page().querySelector('[data-action="restore"]') as HTMLButtonElement).click();
      http
        .expectOne('/api/v1/me/links/Ab12cd34/restore')
        .flush({}, { status: 503, statusText: 'Unavailable' });
    }
    fixture.detectChanges();

    expect(notificationMessages()).toContain(message);
    expect(page().textContent).not.toContain('No pudimos cargar tus enlaces');
    expect(page().textContent).toContain('Ab12cd34');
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

  it('loads and presents observed redirect analytics without human-traffic claims', () => {
    http.expectOne('/api/v1/me').flush(data);
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: null });
    fixture.detectChanges();
    page().querySelector('[data-action="analytics"]')?.dispatchEvent(new Event('click'));
    fixture.detectChanges();
    expect(page().textContent).toContain('Cargando analíticas');
    http.expectOne('/api/v1/me/links/Ab12cd34/analytics').flush({
      lifetimeTotal: 7,
      daily: [
        { date: '2026-01-01', count: 3 },
        { date: '2026-01-02', count: 0 },
      ],
      countries: { US: 5, Other: 2, Unknown: 1 },
      botTotals: { BOT_IDENTIFIED: 2, NOT_IDENTIFIED_AS_BOT: 5 },
      retentionStart: '2025-01-02',
      dataAsOf: '2026-01-02T00:00:00Z',
      stale: false,
    });
    fixture.detectChanges();
    expect(page().textContent).toContain('Redirecciones activas observadas');
    expect(page().textContent).toContain('7');
    expect(page().textContent).toContain('Estados Unidos');
    expect(page().textContent).toContain('Otros (Other)');
    expect(page().textContent).toContain('Desconocido (Unknown)');
    expect(page().textContent).toContain('Automatizadas');
    expect(page().textContent).toContain('no visitas al destino');
    expect(page().textContent).toContain('no confirma que el resto del tráfico sea humano');
  });

  it('announces stale and unavailable analytics states', () => {
    http.expectOne('/api/v1/me').flush(data);
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: null });
    fixture.detectChanges();
    page().querySelector('[data-action="analytics"]')?.dispatchEvent(new Event('click'));
    http.expectOne('/api/v1/me/links/Ab12cd34/analytics').flush({
      lifetimeTotal: 0,
      daily: [],
      countries: {},
      botTotals: { BOT_IDENTIFIED: 0, NOT_IDENTIFIED_AS_BOT: 0 },
      retentionStart: '2025-01-02',
      dataAsOf: '2025-01-02T00:00:00Z',
      stale: true,
    });
    fixture.detectChanges();
    expect(page().textContent).toContain('Los datos pueden estar desactualizados');
    page().querySelector('[data-action="analytics"]')?.dispatchEvent(new Event('click'));
    http
      .expectOne('/api/v1/me/links/Ab12cd34/analytics')
      .flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(page().textContent).toContain('Las analíticas no están disponibles temporalmente');
  });

  it('loads global analytics with accessible countries and retention metadata', () => {
    http.expectOne('/api/v1/me').flush(data);
    expect(page().textContent).toContain('Cargando el resumen global');
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [], nextCursor: null });
    flushGlobal();
    fixture.detectChanges();

    const overview = page().querySelector('.overview') as HTMLElement;
    expect(overview.textContent).toContain('Resumen global');
    expect(overview.textContent).toContain('12');
    expect(overview.textContent).toContain('Desconocido (Unknown)');
    expect(overview.textContent).toContain('El detalle diario se conserva desde');
    expect(overview.querySelector('app-country-distribution-chart caption')?.textContent).toContain(
      'Distribución de redirecciones por país',
    );
    expect(overview.querySelector('section')?.getAttribute('aria-label')).toBe(
      'Resumen analítico de todos tus enlaces',
    );
  });

  it('shows retryable global errors and an honest empty state', () => {
    http.expectOne('/api/v1/me').flush(data);
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [], nextCursor: null });
    http.expectOne('/api/v1/me/analytics').flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(page().querySelector('.overview [role="alert"]')?.textContent).toContain(
      'No pudimos cargar el resumen global',
    );

    (page().querySelector('.overview button') as HTMLButtonElement).click();
    flushGlobal({ ...globalAnalytics, lifetimeTotal: 0, daily: [], countries: {} });
    fixture.detectChanges();
    expect(page().textContent).not.toContain('Todavía no hay redirecciones activas observadas');
    expect(page().textContent).toContain('Todavía no hay distribución por país');
  });

  function notificationMessages(): string[] {
    return TestBed.inject(NotificationStore)
      .notifications()
      .map((notification) => notification.message);
  }

  function flushGlobal(response = globalAnalytics): void {
    http.expectOne('/api/v1/me/analytics').flush(response);
  }
});
