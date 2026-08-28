import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { OwnerLinksPage } from './owner-links-page';
import { SessionStore } from '../auth/session-store';
import { NotificationStore } from '../../shared/notifications/notification-store';
import { Analytics } from './owner-links-api';
import { CUTTER_REDUCED_MOTION } from '../create-link/cutting-scissors';

describe('owner dashboard', () => {
  let fixture: ComponentFixture<OwnerLinksPage>;
  let http: HttpTestingController;
  let showModalCalls: number;
  beforeEach(async () => {
    stubReducedMotion(false);
    showModalCalls = 0;
    HTMLDialogElement.prototype.showModal = function () {
      showModalCalls += 1;
      this.setAttribute('open', '');
    };
    await TestBed.configureTestingModule({
      imports: [OwnerLinksPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'app/login', component: OwnerLinksPage }]),
        { provide: CUTTER_REDUCED_MOTION, useValue: () => true },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(OwnerLinksPage);
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionStore).state.set('active');
    TestBed.inject(NotificationStore).clear();
    fixture.detectChanges();
  });
  afterEach(() => {
    TestBed.inject(NotificationStore).clear();
    http.verify();
    vi.unstubAllGlobals();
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
    reputation: null,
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
    flushGlobal();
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

  it('renders permanent links honestly without trying to format a missing date', () => {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http.expectOne('/api/v1/me/links?filter=active&limit=20').flush({
      items: [{ ...link, expiresAt: null }],
      nextCursor: null,
    });
    fixture.detectChanges();

    expect(page().textContent).toContain('No expira');
    expect(page().textContent).not.toContain('No disponible');
  });

  it('renders only the approved simple reputation states and omits historical null copy', () => {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http.expectOne('/api/v1/me/links?filter=active&limit=20').flush({
      items: [
        {
          ...link,
          code: 'Pending1',
          reputation: { status: 'PENDING', checkedAt: null, verdictExpiresAt: null },
        },
        {
          ...link,
          code: 'Reviewed1',
          reputation: {
            status: 'REVIEWED',
            checkedAt: '2026-01-01T00:00:00Z',
            verdictExpiresAt: null,
          },
        },
        {
          ...link,
          code: 'Blocked1',
          reputation: {
            status: 'BLOCKED',
            checkedAt: '2026-01-01T00:00:00Z',
            verdictExpiresAt: '2026-01-02T00:00:00Z',
          },
        },
        { ...link, code: 'Historical', reputation: null },
      ],
      nextCursor: null,
    });
    fixture.detectChanges();
    expect(page().textContent).toContain('Pendiente de revisión');
    expect(page().textContent).toContain('Revisado');
    expect(page().textContent).toContain('Bloqueado');
    expect(
      [...page().querySelectorAll('.reputation')].map((status) =>
        status.getAttribute('aria-label'),
      ),
    ).toEqual([
      'Revisión de reputación: pendiente',
      'Revisión de reputación: revisado',
      'Revisión de reputación: bloqueado',
    ]);
    const historical = [...page().querySelectorAll('.link-card')].find((card) =>
      card.textContent?.includes('Historical'),
    ) as HTMLElement;
    expect(historical.textContent).not.toContain('Pendiente de revisión');
    expect(historical.textContent).not.toContain('Bloqueado');
  });

  it('displays a custom alias and its alias-aware public URL', () => {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http.expectOne('/api/v1/me/links?filter=active&limit=20').flush({
      items: [{ ...link, alias: 'My-Story', shortUrl: 'https://short.link/r/My-Story' }],
      nextCursor: null,
    });
    fixture.detectChanges();
    expect(page().querySelector('.primary-identity')?.textContent).toBe('My-Story');
    expect(page().textContent).toContain('https://short.link/r/My-Story');
    expect(page().textContent).not.toContain('Ab12cd34');
    expect(page().textContent).not.toContain('ACTIVO');
    expect(page().querySelector('.link-card .sr-only')?.textContent).toContain('Estado: activo');
  });

  it('filters, paginates opaque cursors, confirms delete, and restores deleted rows', () => {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: 'next' });
    fixture.detectChanges();
    (page().querySelector('.link-card .actions .secondary') as HTMLButtonElement).click();
    fixture.detectChanges();
    const dialog = page().querySelector('dialog.confirm') as HTMLDialogElement;
    expect(showModalCalls).toBe(1);
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-labelledby')).toBe('delete-confirm-title');
    expect(page().textContent).toContain('¿Quieres eliminar el enlace Ab12cd34?');
    (page().querySelector('[data-action="confirm-delete"]') as HTMLButtonElement).click();
    http
      .expectOne('/api/v1/me/links/Ab12cd34')
      .flush(null, { status: 204, statusText: 'No Content' });
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [], nextCursor: null });
    fixture.detectChanges();
    expect(page().querySelector('#owner-empty')).toBe(document.activeElement);
    expect(page().querySelector('#dashboard-title')).not.toBe(document.activeElement);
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
    expect(page().querySelector('#dashboard-title') as HTMLElement).toBe(document.activeElement);
  });

  it('focuses the next or previous surviving link after successful deletion', () => {
    const first = { ...link, code: 'First111', shortUrl: 'https://short.link/First111' };
    const last = { ...link, code: 'Last3333', shortUrl: 'https://short.link/Last3333' };
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [first, link, last], nextCursor: null });
    fixture.detectChanges();

    const deleteButtons = page().querySelectorAll<HTMLButtonElement>('.actions .secondary');
    deleteButtons[1].click();
    fixture.detectChanges();
    (page().querySelector('[data-action="confirm-delete"]') as HTMLButtonElement).click();
    http
      .expectOne('/api/v1/me/links/Ab12cd34')
      .flush(null, { status: 204, statusText: 'No Content' });
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [first, last], nextCursor: null });
    fixture.detectChanges();

    expect(document.activeElement).toBe(
      page().querySelector('[data-link-code="Last3333"] .short-url'),
    );
    expect(document.activeElement).not.toBe(page().querySelector('#dashboard-title'));

    (
      page().querySelector('[data-link-code="Last3333"] .actions .secondary') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (page().querySelector('[data-action="confirm-delete"]') as HTMLButtonElement).click();
    http
      .expectOne('/api/v1/me/links/Last3333')
      .flush(null, { status: 204, statusText: 'No Content' });
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [first], nextCursor: null });
    fixture.detectChanges();

    expect(document.activeElement).toBe(
      page().querySelector('[data-link-code="First111"] .short-url'),
    );
  });

  it('handles the dialog cancel event and explicit cancel action with coherent focus', () => {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: null });
    fixture.detectChanges();
    const trigger = page().querySelector('.link-card .actions .secondary') as HTMLButtonElement;

    trigger.click();
    fixture.detectChanges();

    const dialog = page().querySelector('dialog.confirm') as HTMLDialogElement;
    const cancel = dialog.querySelector('[data-action="cancel-delete"]') as HTMLButtonElement;
    expect(showModalCalls).toBe(1);
    expect(dialog.open).toBe(true);
    expect(document.activeElement).toBe(cancel);

    const cancelEvent = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancelEvent);
    fixture.detectChanges();

    expect(cancelEvent.defaultPrevented).toBe(true);
    expect(page().querySelector('dialog.confirm')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    trigger.click();
    fixture.detectChanges();
    expect(showModalCalls).toBe(2);

    const reopenedDialog = page().querySelector('dialog.confirm') as HTMLDialogElement;
    const reopenedCancel = reopenedDialog.querySelector(
      '[data-action="cancel-delete"]',
    ) as HTMLButtonElement;
    expect(document.activeElement).toBe(reopenedCancel);

    reopenedCancel.click();
    fixture.detectChanges();

    expect(page().querySelector('dialog.confirm')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    http.expectNone('/api/v1/me/links/Ab12cd34');
  });

  it('announces non-session errors', () => {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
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
    flushGlobal();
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

    const deleteTrigger = page().querySelector('.actions .secondary') as HTMLButtonElement;
    if (operation === 'delete') {
      deleteTrigger.click();
      fixture.detectChanges();
      (page().querySelector('[data-action="confirm-delete"]') as HTMLButtonElement).click();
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
    if (operation === 'delete') expect(document.activeElement).toBe(deleteTrigger);
  });

  it('routes a lost session to sign in without storage', async () => {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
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
    flushGlobal();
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
    flushGlobal();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: null });
    fixture.detectChanges();
    page().querySelector('[data-action="analytics"]')?.dispatchEvent(new Event('click'));
    fixture.detectChanges();
    expect(page().textContent).toContain('Cargando analíticas');
    const openingPanel = page().querySelector('#analytics-Ab12cd34') as HTMLElement;
    const openingToggle = page().querySelector('[data-action="analytics"]') as HTMLButtonElement;
    expect(openingPanel.classList).not.toContain('closing');
    expect(openingPanel.getAttribute('aria-hidden')).toBe('false');
    expect(openingPanel.hasAttribute('inert')).toBe(false);
    expect(openingToggle.getAttribute('aria-expanded')).toBe('true');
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
    const loadedAnalytics = page().querySelector('.analytics-loaded') as HTMLElement;
    expect(loadedAnalytics.hasAttribute('aria-hidden')).toBe(false);
    expect(loadedAnalytics.querySelector('app-analytics-panel')).not.toBeNull();
    expect(page().textContent).toContain('Redirecciones activas observadas');
    expect(page().textContent).toContain('7');
    expect(page().textContent).toContain('Estados Unidos');
    expect(page().textContent).toContain('Otros (Other)');
    expect(page().textContent).toContain('Desconocido (Unknown)');
    expect(page().textContent).toContain('El detalle diario se conserva desde');
    expect(page().textContent).toContain('Automatizadas');
    expect(page().textContent).toContain('no visitas al destino');
    expect(page().textContent).toContain('no confirma que el resto del tráfico sea humano');
    const toggle = page().querySelector('[data-action="analytics"]') as HTMLButtonElement;
    expect(toggle.textContent).toContain('Cerrar analíticas');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    toggle.focus();
    toggle.click();
    fixture.detectChanges();
    const closingPanel = page().querySelector('#analytics-Ab12cd34') as HTMLElement;
    expect(closingPanel.textContent).toContain('Redirecciones activas observadas');
    expect(closingPanel.classList).toContain('closing');
    expect(closingPanel.getAttribute('aria-hidden')).toBe('true');
    expect(closingPanel.hasAttribute('inert')).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('Ver analíticas');
    expect(document.activeElement).toBe(toggle);

    toggle.click();
    fixture.detectChanges();
    dispatchTransitionEnd(closingPanel, 'opacity');
    dispatchTransitionEnd(
      closingPanel.querySelector('app-analytics-panel') as HTMLElement,
      'grid-template-rows',
    );
    fixture.detectChanges();
    expect(page().querySelector('#analytics-Ab12cd34')).toBe(closingPanel);

    dispatchTransitionEnd(closingPanel, 'grid-template-rows');
    fixture.detectChanges();
    expect(page().querySelector('#analytics-Ab12cd34')).toBeNull();
  });

  it('closes per-link analytics immediately when reduced motion is preferred', () => {
    stubReducedMotion(true);
    loadDashboard();
    const toggle = page().querySelector('[data-action="analytics"]') as HTMLButtonElement;
    toggle.click();
    http.expectOne('/api/v1/me/links/Ab12cd34/analytics').flush(globalAnalytics);
    fixture.detectChanges();

    toggle.click();
    fixture.detectChanges();

    expect(page().querySelector('#analytics-Ab12cd34')).toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('discards a pending close when switching, filtering, or searching', () => {
    const second = { ...link, code: 'Ef56gh78', shortUrl: 'https://short.link/Ef56gh78' };
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link, second], nextCursor: null });
    fixture.detectChanges();

    let toggles = page().querySelectorAll<HTMLButtonElement>('[data-action="analytics"]');
    toggles[0].click();
    http.expectOne('/api/v1/me/links/Ab12cd34/analytics').flush(globalAnalytics);
    fixture.detectChanges();
    toggles[0].click();
    fixture.detectChanges();
    toggles[1].click();
    http.expectOne('/api/v1/me/links/Ef56gh78/analytics').flush({
      ...globalAnalytics,
      lifetimeTotal: 22,
    });
    fixture.detectChanges();
    expect(page().querySelector('#analytics-Ab12cd34')).toBeNull();
    expect(page().querySelector('#analytics-Ef56gh78')?.textContent).toContain('22');

    toggles = page().querySelectorAll<HTMLButtonElement>('[data-action="analytics"]');
    toggles[1].click();
    fixture.detectChanges();
    const filter = page().querySelector('#filter') as HTMLSelectElement;
    filter.value = 'expired';
    filter.dispatchEvent(new Event('change'));
    http
      .expectOne('/api/v1/me/links?filter=expired&limit=20')
      .flush({ items: [link], nextCursor: null });
    fixture.detectChanges();
    expect(page().querySelector('.analytics-collapse')).toBeNull();

    const currentToggle = page().querySelector('[data-action="analytics"]') as HTMLButtonElement;
    currentToggle.click();
    http.expectOne('/api/v1/me/links/Ab12cd34/analytics').flush(globalAnalytics);
    fixture.detectChanges();
    currentToggle.click();
    const search = page().querySelector('#link-search') as HTMLInputElement;
    search.value = 'different';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    page()
      .querySelector('.search')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    http
      .expectOne('/api/v1/me/links?filter=expired&limit=20&q=different')
      .flush({ items: [], nextCursor: null });
    fixture.detectChanges();
    expect(page().querySelector('.analytics-collapse')).toBeNull();
  });

  it('announces stale and unavailable analytics states', () => {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: null });
    fixture.detectChanges();
    page().querySelector('[data-action="analytics"]')?.dispatchEvent(new Event('click'));
    fixture.detectChanges();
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
    fixture.detectChanges();
    dispatchTransitionEnd(
      page().querySelector('.analytics-collapse') as HTMLElement,
      'grid-template-rows',
    );
    fixture.detectChanges();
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

  it('creates an aliased link in place and refreshes the list and global summary', async () => {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: null });
    fixture.detectChanges();
    const creator = page().querySelector('app-dashboard-link-creator') as HTMLElement;
    openDashboardAdvanced();
    const destination = creator.querySelector('#dashboard-destination') as HTMLInputElement;
    const alias = creator.querySelector('#dashboard-link-advanced-alias') as HTMLInputElement;
    destination.value = ' https://example.com/new ';
    destination.dispatchEvent(new Event('input'));
    alias.value = 'My-New-Link';
    alias.dispatchEvent(new Event('input'));
    creator.querySelector('form')?.dispatchEvent(new Event('submit'));

    const creation = http.expectOne('/api/v1/links');
    expect(creation.request.body).toEqual({
      destination: 'https://example.com/new',
      alias: 'My-New-Link',
      expirationPolicy: 'THIRTY_DAYS',
    });
    creation.flush({
      code: 'New12abc',
      alias: 'My-New-Link',
      expiresAt: '2027-01-01T00:00:00Z',
      publicUrl: 'https://short.link/r/My-New-Link',
    });
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [{ ...link, code: 'New12abc' }], nextCursor: null });
    flushGlobal({ ...globalAnalytics, lifetimeTotal: 13 });
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve));

    expect(creator.textContent).toContain('https://short.link/r/My-New-Link');
    expect(creator.querySelector('app-created-link-result')).not.toBeNull();
    expect(creator.querySelector('.result')?.closest('.result-slot')).not.toBeNull();
    expect(creator.querySelector('.copy')?.getAttribute('aria-label')).toBe('Copiar enlace corto');
    expect(creator.querySelector('.qr')?.getAttribute('aria-label')).toBe('Descargar código QR');
    expect(notificationMessages()).toContain('Enlace creado.');
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it.each(['ab', '-invalid', 'invalid-', 'with space', 'a'.repeat(33)])(
    'blocks dashboard alias %s before the POST',
    (value) => {
      loadDashboard();
      openDashboardAdvanced();
      const destination = page().querySelector('#dashboard-destination') as HTMLInputElement;
      const alias = page().querySelector('#dashboard-link-advanced-alias') as HTMLInputElement;
      destination.value = 'https://example.com/new';
      destination.dispatchEvent(new Event('input', { bubbles: true }));
      alias.value = value;
      alias.dispatchEvent(new Event('input', { bubbles: true }));

      page()
        .querySelector('app-dashboard-link-creator form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      fixture.detectChanges();

      http.expectNone('/api/v1/links');
      expect(alias.getAttribute('aria-invalid')).toBe('true');
      expect(page().textContent).toContain('Usa entre 3 y 32');
      expect(page().querySelector('.alias-suggestions')).toBeNull();
    },
  );

  it('shows dashboard suggestions only for conflict and applies one for explicit retry', () => {
    loadDashboard();
    openDashboardAdvanced();
    const creator = page().querySelector('app-dashboard-link-creator') as HTMLElement;
    const destination = creator.querySelector('#dashboard-destination') as HTMLInputElement;
    const alias = creator.querySelector('#dashboard-link-advanced-alias') as HTMLInputElement;
    destination.value = 'https://example.com/new';
    destination.dispatchEvent(new Event('input', { bubbles: true }));
    alias.value = 'My-Story';
    alias.dispatchEvent(new Event('input', { bubbles: true }));

    creator
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    http
      .expectOne('/api/v1/links')
      .flush({ code: 'ALIAS_INVALID_FORMAT' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(creator.querySelector('.alias-suggestions')).toBeNull();

    creator
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    http
      .expectOne('/api/v1/links')
      .flush({ code: 'ALIAS_CANONICAL_CONFLICT' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    const suggestion = creator.querySelector('.alias-suggestion') as HTMLButtonElement;
    const suggestedAlias = suggestion.textContent?.trim() as string;
    expect(suggestion.type).toBe('button');
    expect(suggestion.getAttribute('aria-label')).toContain('Usar el alias');

    suggestion.click();
    fixture.detectChanges();

    expect(alias.value).toBe(suggestedAlias);
    expect(destination.value).toBe('https://example.com/new');
    expect(creator.querySelector('[role="alert"]')).toBeNull();
    expect(creator.querySelector('.alias-suggestions')).toBeNull();
    expect(document.activeElement).toBe(alias);
    http.expectNone('/api/v1/links');

    creator
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(http.expectOne('/api/v1/links').request.body).toEqual({
      destination: 'https://example.com/new',
      alias: suggestedAlias,
      expirationPolicy: 'THIRTY_DAYS',
    });
  });

  it('expires the active session and routes to sign in when dashboard creation returns 401', async () => {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: null });
    TestBed.inject(SessionStore).markActive();
    fixture.detectChanges();

    const destination = page().querySelector('#dashboard-destination') as HTMLInputElement;
    destination.value = 'https://example.com/new';
    destination.dispatchEvent(new Event('input'));
    page().querySelector('app-dashboard-link-creator form')?.dispatchEvent(new Event('submit'));
    http
      .expectOne('/api/v1/links')
      .flush({ code: 'AUTHENTICATION_FAILED' }, { status: 401, statusText: 'Unauthorized' });

    await fixture.whenStable();
    expect(TestBed.inject(SessionStore).state()).toBe('anonymous');
    expect(TestBed.inject(SessionStore).securityNotice()).toBe(true);
    expect(TestBed.inject(Router).url).toBe('/app/login');
    expect(notificationMessages()).toEqual([]);
  });

  it('ignores stale boot list and global responses after a created-link refresh', () => {
    http.expectOne('/api/v1/me').flush(data);
    fixture.detectChanges();
    const destination = page().querySelector('#dashboard-destination') as HTMLInputElement;
    destination.value = 'https://example.com/new';
    destination.dispatchEvent(new Event('input'));
    page().querySelector('app-dashboard-link-creator form')?.dispatchEvent(new Event('submit'));
    http.expectOne('/api/v1/links').flush({
      code: 'New12abc',
      alias: null,
      expiresAt: '2027-01-01T00:00:00Z',
      publicUrl: 'https://short.link/New12abc',
    });

    const lists = http.match('/api/v1/me/links?filter=active&limit=20');
    const summaries = http.match('/api/v1/me/analytics');
    expect(lists).toHaveLength(2);
    expect(summaries).toHaveLength(2);
    lists[1].flush({ items: [{ ...link, code: 'New12abc' }], nextCursor: null });
    summaries[1].flush({ ...globalAnalytics, lifetimeTotal: 13 });
    lists[0].flush({ items: [link], nextCursor: null });
    summaries[0].flush(globalAnalytics);
    fixture.detectChanges();

    expect(page().querySelector('.link-card .primary-identity')?.textContent).toBe('New12abc');
    expect((page().querySelector('.overview') as HTMLElement).textContent).toContain('13');
  });

  it('ignores an older per-link analytics response after selecting another link', () => {
    const second = { ...link, code: 'Ef56gh78', shortUrl: 'https://short.link/Ef56gh78' };
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link, second], nextCursor: null });
    fixture.detectChanges();

    const buttons = page().querySelectorAll<HTMLButtonElement>('[data-action="analytics"]');
    buttons[0].click();
    buttons[1].click();
    const first = http.expectOne('/api/v1/me/links/Ab12cd34/analytics');
    http
      .expectOne('/api/v1/me/links/Ef56gh78/analytics')
      .flush({ ...globalAnalytics, lifetimeTotal: 22 });
    first.flush({ ...globalAnalytics, lifetimeTotal: 11 });
    fixture.detectChanges();

    const detail = page().querySelector('#analytics-Ef56gh78') as HTMLElement;
    expect(detail.textContent).toContain('22');
    expect(detail.textContent).not.toContain('11');
    expect(page().querySelector('#analytics-Ab12cd34')).toBeNull();
  });

  it('removes alias prefix decoration while preserving its label and validation help', () => {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [], nextCursor: null });
    fixture.detectChanges();

    openDashboardAdvanced();
    const alias = page().querySelector('#dashboard-link-advanced-alias') as HTMLInputElement;
    expect(alias).not.toBeNull();
    expect(alias.getAttribute('aria-describedby')).toBe('dashboard-link-advanced-alias-help');
    expect(
      page().querySelector('label[for="dashboard-link-advanced-alias"]')?.textContent,
    ).toContain('Alias personalizado');
    expect(page().querySelector('.alias-row')).toBeNull();
  });

  it('searches owner-wide, keeps query through filters and pagination, and clears it', () => {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: null });
    fixture.detectChanges();

    const search = page().querySelector('#link-search') as HTMLInputElement;
    search.value = 'My-Story';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    page()
      .querySelector('.search')
      ?.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
    expect(page().querySelector('.live')?.textContent).toContain('Cargando tus enlaces');
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20&q=My-Story')
      .flush({ items: [link], nextCursor: 'searched-next' });
    fixture.detectChanges();

    (page().querySelector('.pagination button:last-child') as HTMLButtonElement).click();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20&q=My-Story&cursor=searched-next')
      .flush({ items: [link], nextCursor: null });
    fixture.detectChanges();

    (page().querySelector('#filter') as HTMLSelectElement).value = 'expired';
    (page().querySelector('#filter') as HTMLSelectElement).dispatchEvent(new Event('change'));
    http
      .expectOne('/api/v1/me/links?filter=expired&limit=20&q=My-Story')
      .flush({ items: [], nextCursor: null });
    fixture.detectChanges();
    expect(page().textContent).toContain('coincidan con tu búsqueda y este filtro');

    (page().querySelector('.search .secondary') as HTMLButtonElement).click();
    http
      .expectOne('/api/v1/me/links?filter=expired&limit=20')
      .flush({ items: [], nextCursor: null });
    fixture.detectChanges();
    expect(search.value).toBe('');
    expect(page().textContent).toContain('No hay enlaces para este filtro');
  });

  it('ignores stale search responses and exposes the existing retryable list error', () => {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: null });
    fixture.detectChanges();

    const search = page().querySelector('#link-search') as HTMLInputElement;
    const submit = (query: string) => {
      search.value = query;
      search.dispatchEvent(new Event('input', { bubbles: true }));
      page()
        .querySelector('.search')
        ?.dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();
    };
    submit('first');
    const first = http.expectOne('/api/v1/me/links?filter=active&limit=20&q=first');
    submit('second');
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20&q=second')
      .flush({ items: [{ ...link, code: 'Second22' }], nextCursor: null });
    first.flush({ items: [{ ...link, code: 'First111' }], nextCursor: null });
    fixture.detectChanges();
    expect(page().querySelector('.primary-identity')?.textContent).toBe('Second22');

    submit('failure');
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20&q=failure')
      .flush({}, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(page().querySelector('#owner-error')?.textContent).toContain(
      'No pudimos cargar tus enlaces',
    );
  });

  function notificationMessages(): string[] {
    return TestBed.inject(NotificationStore)
      .notifications()
      .map((notification) => notification.message);
  }

  function loadDashboard(): void {
    http.expectOne('/api/v1/me').flush(data);
    flushGlobal();
    http
      .expectOne('/api/v1/me/links?filter=active&limit=20')
      .flush({ items: [link], nextCursor: null });
    fixture.detectChanges();
  }

  function openDashboardAdvanced(): void {
    const toggle = page().querySelector('.advanced-toggle') as HTMLButtonElement;
    if (toggle.getAttribute('aria-expanded') === 'false') {
      toggle.click();
      fixture.detectChanges();
    }
  }

  function flushGlobal(response = globalAnalytics): void {
    http.expectOne('/api/v1/me/analytics').flush(response);
  }

  function dispatchTransitionEnd(target: HTMLElement, propertyName: string): void {
    const event = new Event('transitionend', { bubbles: true }) as TransitionEvent;
    Object.defineProperty(event, 'propertyName', { value: propertyName });
    target.dispatchEvent(event);
  }

  function stubReducedMotion(matches: boolean): void {
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(() => true),
      })),
    );
  }
});
