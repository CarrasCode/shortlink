import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CreateLinkPage, QR_DOWNLOAD, downloadQrPng } from './create-link-page';
import { SessionStore } from '../auth/session-store';
import { CUTTER_ANIMATION, CUTTER_REDUCED_MOTION } from './cutting-scissors';
import { NotificationStore } from '../../shared/notifications/notification-store';

describe('CreateLinkPage', () => {
  let fixture: ComponentFixture<CreateLinkPage>;
  let http: HttpTestingController;
  let animationRunner: ReturnType<typeof vi.fn>;
  let qrDownload: ReturnType<typeof vi.fn>;
  let reducedMotion: boolean;

  beforeEach(async () => {
    animationRunner = vi.fn(() => null);
    qrDownload = vi.fn().mockResolvedValue(undefined);
    reducedMotion = false;
    await TestBed.configureTestingModule({
      imports: [CreateLinkPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: CUTTER_ANIMATION, useFactory: () => animationRunner },
        { provide: CUTTER_REDUCED_MOTION, useFactory: () => () => reducedMotion },
        { provide: QR_DOWNLOAD, useFactory: () => qrDownload },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CreateLinkPage);
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(NotificationStore).clear();
    fixture.detectChanges();
  });

  afterEach(() => {
    TestBed.inject(NotificationStore).clear();
    http.verify();
  });

  const response = (code: string, publicUrl = `${location.origin}/${code}`) => ({
    code,
    expiresAt: '2030-01-01T00:00:00Z',
    alias: null,
    publicUrl,
  });

  const animation = (finished = Promise.resolve()): Animation =>
    ({ finished, cancel: vi.fn() }) as unknown as Animation;

  it('uses fully Spanish hero copy and limits the analytics claim to saved account links', () => {
    expect(fixture.nativeElement.textContent).toContain('Enlaces largos. Curtu los deja cortos.');
    expect(fixture.nativeElement.textContent).toContain(
      'Consulta la actividad de los enlaces guardados en tu cuenta.',
    );
  });

  it('distinguishes immediate URL validation from post-create protections', () => {
    const help = fixture.nativeElement.querySelector('#form-help') as HTMLElement;
    const protection = fixture.nativeElement.querySelector('.validation') as HTMLElement;

    expect(help.textContent).toContain('Antes de crear, comprobamos su estructura');
    expect(help.textContent).toContain('La reputación se revisa después');
    expect(protection.textContent).toContain('El enlace puede funcionar mientras está pendiente');
    expect(protection.textContent).toContain('se bloquea si resulta peligroso');
    expect(protection.textContent).toContain('uso anónimo o con cuenta');
  });

  it('keeps alias presentation host-neutral while preserving the API-provided result', () => {
    expect(fixture.nativeElement.textContent).toContain('Ejemplo ilustrativo');
    expect(fixture.nativeElement.textContent).toContain('/a83Jk');
    expect(fixture.nativeElement.textContent).toContain('/r/github');
    expect(fixture.nativeElement.textContent).not.toContain('curtu.link');

    TestBed.inject(SessionStore).state.set('active');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#alias')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.alias-input')).toBeNull();

    submitAtFormBoundary('https://example.com/story');
    http
      .expectOne('/api/v1/links')
      .flush(response('host-neutral', 'https://runtime.example/r/My-Story'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.url').textContent).toBe(
      'https://runtime.example/r/My-Story',
    );
  });

  it('resets a successful authenticated result when the alias changes and submits the new alias', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    TestBed.inject(SessionStore).state.set('active');
    fixture.detectChanges();
    const alias = fixture.nativeElement.querySelector('#alias') as HTMLInputElement;
    alias.value = 'first-alias';
    alias.dispatchEvent(new Event('input', { bubbles: true }));

    submitAtFormBoundary('https://example.com/story');
    const first = http.expectOne('/api/v1/links');
    expect(first.request.body).toEqual({
      destination: 'https://example.com/story',
      alias: 'first-alias',
    });
    first.flush(response('first', `${location.origin}/r/first-alias`));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.copy') as HTMLButtonElement).click();
    await flushMicrotasks(3);
    fixture.detectChanges();
    expect(notificationMessages()).toContain('Enlace copiado.');

    alias.value = 'second-alias';
    alias.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(currentTrack().dataset['phase']).toBe('idle');
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();
    expect(fixture.nativeElement.querySelector('.url')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Enlace copiado');

    submitCurrentForm();
    const second = http.expectOne('/api/v1/links');
    expect(second.request.body).toEqual({
      destination: 'https://example.com/story',
      alias: 'second-alias',
    });
    second.flush(response('second', `${location.origin}/r/second-alias`));
  });

  it('starts two delayed shortening cycles with fresh cutters and finishes only after each response', () => {
    submitAtFormBoundary('https://example.com/first');
    const firstRequest = http.expectOne('/api/v1/links');
    const firstTrack = fixture.nativeElement.querySelector('.cut-track') as HTMLElement;
    const firstCycle = firstTrack.closest('.cutting-stage')?.getAttribute('data-cycle');
    expect(firstTrack.dataset['phase']).toBe('pending');
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();

    firstRequest.flush(response('first'));
    fixture.detectChanges();
    expect(firstTrack.dataset['phase']).toBe('success');

    setDestination('https://example.com/second');
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();
    expect(currentTrack().dataset['phase']).toBe('idle');
    submitCurrentForm();
    const secondRequest = http.expectOne('/api/v1/links');
    const secondTrack = currentTrack();
    expect(secondTrack.closest('.cutting-stage')?.getAttribute('data-cycle')).not.toBe(firstCycle);
    expect(secondTrack.dataset['phase']).toBe('pending');
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();

    secondRequest.flush(response('second'));
    fixture.detectChanges();
    expect(secondTrack.dataset['phase']).toBe('success');
    expect(fixture.nativeElement.querySelector('.url').textContent).toContain('/second');
  });

  it('renders one physical seam and a bounded snapshot of the submitted URL material', () => {
    submitAtFormBoundary(`https://example.com/${'long-path/'.repeat(20)}`);
    expect(fixture.nativeElement.querySelectorAll('[data-cut-edge="seam"]')).toHaveLength(1);
    expect(fixture.nativeElement.querySelectorAll('.guide, .excess')).toHaveLength(0);
    const material = fixture.nativeElement.querySelector('.material-copy').textContent as string;
    expect(material.length).toBeLessThanOrEqual(96);
    expect(material.endsWith('…')).toBe(true);
    http.expectOne('/api/v1/links');
  });

  it('cancels transport and active motion when destination changes during pending', () => {
    let resolveTravel!: () => void;
    const travel = new Promise<void>((resolve) => (resolveTravel = resolve));
    const animations = [animation(travel), animation(travel)];
    let animationIndex = 0;
    animationRunner.mockImplementation(() => animations[animationIndex++] ?? animation());
    submitAtFormBoundary('https://example.com/original');
    const request = http.expectOne('/api/v1/links');

    setDestination('https://example.com/edited');

    expect(request.cancelled).toBe(true);
    expect(currentTrack().dataset['phase']).toBe('idle');
    expect(animations[0].cancel as ReturnType<typeof vi.fn>).toHaveBeenCalledOnce();
    expect(animations[1].cancel as ReturnType<typeof vi.fn>).toHaveBeenCalledOnce();
    expect(() => request.flush(response('stale'))).toThrow();
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();
    resolveTravel();
  });

  it('cancels a pending authenticated request when its alias changes', () => {
    TestBed.inject(SessionStore).state.set('active');
    fixture.detectChanges();
    const alias = fixture.nativeElement.querySelector('#alias') as HTMLInputElement;
    alias.value = 'first-alias';
    alias.dispatchEvent(new Event('input', { bubbles: true }));
    submitAtFormBoundary('https://example.com/story');
    const request = http.expectOne('/api/v1/links');

    alias.value = 'replacement';
    alias.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(request.cancelled).toBe(true);
    expect(currentTrack().dataset['phase']).toBe('idle');
    submitCurrentForm();
    const replacement = http.expectOne('/api/v1/links');
    expect(replacement.request.body).toEqual({
      destination: 'https://example.com/story',
      alias: 'replacement',
    });
    replacement.flush(response('replacement'));
  });

  it('waits for controlled motion before announcing and focusing a fast success', async () => {
    let resolveTravel!: () => void;
    const travel = new Promise<void>((resolve) => (resolveTravel = resolve));
    let call = 0;
    animationRunner.mockImplementation(() => animation(call++ === 1 ? travel : Promise.resolve()));
    submitAtFormBoundary('https://example.com/fast');
    http.expectOne('/api/v1/links').flush(response('fast'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.completion-status')).toBeNull();
    expect(document.activeElement).not.toBe(fixture.nativeElement.querySelector('.result'));

    resolveTravel();
    await settleMotion();

    expect(fixture.nativeElement.querySelectorAll('.completion-status')).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.completion-status').textContent).toContain(
      'Enlace corto listo.',
    );
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('.result'));
  });

  it('creates fresh animations for repeated cycles and cancels them on destruction', async () => {
    const animations: Animation[] = [];
    animationRunner.mockImplementation(() => {
      const item = animation();
      animations.push(item);
      return item;
    });
    submitAtFormBoundary('https://example.com/first');
    http.expectOne('/api/v1/links').flush(response('first'));
    await settleMotion();
    const firstCycleCount = animations.length;
    setDestination('https://example.com/second');
    submitCurrentForm();
    const pending = http.expectOne('/api/v1/links');
    expect(animations.length).toBeGreaterThan(firstCycleCount);
    expect(new Set(animations).size).toBe(animations.length);

    fixture.destroy();
    expect(pending.cancelled).toBe(true);
    expect(
      animations.some((item) => (item.cancel as ReturnType<typeof vi.fn>).mock.calls.length),
    ).toBe(true);
  });

  it('starts at origin and measures a fresh seam across three complete cycles', async () => {
    const surface = fixture.nativeElement.querySelector('.cut-track') as HTMLElement;
    const seam = fixture.nativeElement.querySelector('.cut-seam') as HTMLElement;
    const scissors = fixture.nativeElement.querySelector('.scissors') as SVGElement;
    let seamLeft = 200;
    surface.getBoundingClientRect = vi.fn(() => rect(0, 500, 500, 52));
    seam.getBoundingClientRect = vi.fn(() => rect(seamLeft, seamLeft + 2, 2, 40));
    scissors.getBoundingClientRect = vi.fn(() => rect(10, 50, 40, 35));
    const created: Animation[] = [];
    animationRunner.mockImplementation(() => {
      const item = animation();
      created.push(item);
      return item;
    });

    for (const [index, left] of [200, 260, 180].entries()) {
      seamLeft = left;
      if (index > 0) {
        setDestination(`https://example.com/cycle-${index + 1}`);
        expect(
          created
            .slice(0, created.length)
            .every((item) => (item.cancel as ReturnType<typeof vi.fn>).mock.calls.length > 0),
        ).toBe(true);
        submitCurrentForm();
      } else {
        submitAtFormBoundary('https://example.com/cycle-1');
      }
      http.expectOne('/api/v1/links').flush(response(`cycle-${index + 1}`));
      await settleMotion();
    }

    const travels = animationRunner.mock.calls.filter(
      ([, , options]) => (options as KeyframeAnimationOptions).delay === 140,
    );
    expect(travels).toHaveLength(3);
    expect(travels.map(([, keyframes]) => (keyframes as Keyframe[])[0]['transform'])).toEqual([
      'translateX(0) rotate(-7deg)',
      'translateX(0) rotate(-7deg)',
      'translateX(0) rotate(-7deg)',
    ]);
    expect(travels.map(([, keyframes]) => (keyframes as Keyframe[])[1]['transform'])).toEqual([
      'translateX(168.4px) rotate(-1deg)',
      'translateX(228.4px) rotate(-1deg)',
      'translateX(148.4px) rotate(-1deg)',
    ]);
  });

  it('closes opposite blades monotonically around their shared SVG rivet', async () => {
    let resolveTravel!: () => void;
    const travel = new Promise<void>((resolve) => (resolveTravel = resolve));
    let call = 0;
    animationRunner.mockImplementation(() => animation(call++ === 1 ? travel : Promise.resolve()));
    const topBlade = fixture.nativeElement.querySelector(
      '.scissors path:first-of-type',
    ) as SVGPathElement;
    const bottomBlade = fixture.nativeElement.querySelector(
      '.scissors path:nth-of-type(2)',
    ) as SVGPathElement;

    submitAtFormBoundary('https://example.com/blades');
    http.expectOne('/api/v1/links').flush(response('blades'));
    resolveTravel();
    await settleMotion();

    expect(getComputedStyle(topBlade).getPropertyValue('transform-box')).toBe('view-box');
    expect(getComputedStyle(topBlade).transformOrigin).toBe('25px 23px');
    expect(getComputedStyle(bottomBlade).transformOrigin).toBe('25px 23px');
    expect(animationKeyframes(topBlade)).toEqual([
      { transform: 'rotate(0)' },
      { transform: 'rotate(-17deg)' },
    ]);
    expect(animationKeyframes(bottomBlade)).toEqual([
      { transform: 'rotate(0)' },
      { transform: 'rotate(17deg)' },
    ]);
    const distances = [0, 0.5, 1].map(bladeTipDistance);
    expect(distances[1]).toBeLessThan(distances[0]);
    expect(distances[2]).toBeLessThan(distances[1]);
    expect(distances[2]).toBeLessThanOrEqual(8);
  });

  it('keeps strip height stable through blade close before unfolding measured content', async () => {
    let resolveTravel!: () => void;
    let resolveBlade!: () => void;
    const travel = new Promise<void>((resolve) => (resolveTravel = resolve));
    const blades = new Promise<void>((resolve) => (resolveBlade = resolve));
    let call = 0;
    animationRunner.mockImplementation(() =>
      animation(call++ === 1 ? travel : call === 3 || call === 4 ? blades : Promise.resolve()),
    );
    const retained = fixture.nativeElement.querySelector('.retained-fragment') as HTMLElement;
    retained.getBoundingClientRect = vi.fn(() => rect(0, 300, 300, 52));
    submitAtFormBoundary('https://example.com/unfold');
    http.expectOne('/api/v1/links').flush(response('unfold'));
    fixture.detectChanges();
    const result = fixture.nativeElement.querySelector('.result') as HTMLElement;
    Object.defineProperty(result, 'scrollHeight', { configurable: true, value: 100 });

    expect(getComputedStyle(result).position).toBe('absolute');
    expect(currentTrack().classList.contains('is-stable')).toBe(false);
    expect(heightAnimations(retained)).toHaveLength(0);
    resolveTravel();
    await flushMicrotasks(10);
    expect(currentTrack().dataset['phase']).toBe('pending');
    expect(currentTrack().classList.contains('is-stable')).toBe(false);
    expect(getComputedStyle(fixture.nativeElement.querySelector('.cut-seam')).display).not.toBe(
      'none',
    );
    expect(heightAnimations(retained)).toHaveLength(0);

    resolveBlade();
    await settleMotion();
    expect(currentTrack().dataset['phase']).toBe('success');
    expect(currentTrack().classList.contains('is-stable')).toBe(true);
    expect(getComputedStyle(fixture.nativeElement.querySelector('.cut-seam')).display).toBe('none');
    const unfold = heightAnimations(retained);
    expect(unfold).toHaveLength(1);
    expect(unfold[0]).toEqual([
      expect.objectContaining({ height: '52px' }),
      expect.objectContaining({ height: '152px' }),
    ]);
    expect(fixture.nativeElement.querySelector('.result.ready')).toBe(result);
    expect(getComputedStyle(currentTrack()).overflow).toBe('visible');
    expect(getComputedStyle(retained).overflow).toBe('visible');
    expect(retained.style.clipPath).toBe('none');
  });

  it('sets stable only after the retained unfold animation completes and cleans its fill effect', async () => {
    let resolveTravel!: () => void;
    let resolveRetained!: () => void;
    const travel = new Promise<void>((resolve) => (resolveTravel = resolve));
    const retainedFinished = new Promise<void>((resolve) => (resolveRetained = resolve));
    const retained = fixture.nativeElement.querySelector('.retained-fragment') as HTMLElement;
    retained.getBoundingClientRect = vi.fn(() => rect(0, 300, 300, 52));
    let retainedAnimation: Animation | undefined;
    let call = 0;
    animationRunner.mockImplementation((element, keyframes) => {
      const item = animation(
        call++ === 1
          ? travel
          : element === retained && (keyframes as Keyframe[])[0]['height']
            ? retainedFinished
            : Promise.resolve(),
      );
      if (element === retained && (keyframes as Keyframe[])[0]['height']) retainedAnimation = item;
      return item;
    });
    submitAtFormBoundary('https://example.com/stable');
    http.expectOne('/api/v1/links').flush(response('stable'));
    fixture.detectChanges();
    Object.defineProperty(fixture.nativeElement.querySelector('.result'), 'scrollHeight', {
      configurable: true,
      value: 100,
    });

    resolveTravel();
    await flushMicrotasks(12);
    fixture.detectChanges();
    expect(currentTrack().dataset['phase']).toBe('success');
    expect(currentTrack().classList.contains('is-stable')).toBe(false);

    resolveRetained();
    await settleMotion();
    expect(currentTrack().classList.contains('is-stable')).toBe(true);
    expect(retained.style.height).toBe('152px');
    expect(retained.style.clipPath).toBe('none');
    expect(retainedAnimation?.cancel).toHaveBeenCalledOnce();
  });

  it('cancels pending travel and retracts on error without clearing the submitted URL', () => {
    const pendingAnimations = [
      animation(new Promise(() => undefined)),
      animation(new Promise(() => undefined)),
    ];
    let index = 0;
    animationRunner.mockImplementation(() => pendingAnimations[index++] ?? animation());
    submitAtFormBoundary('https://example.com/error');
    http
      .expectOne('/api/v1/links')
      .flush({ code: 'INVALID_DESTINATION' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(pendingAnimations[0].cancel as ReturnType<typeof vi.fn>).toHaveBeenCalledOnce();
    expect(pendingAnimations[1].cancel as ReturnType<typeof vi.fn>).toHaveBeenCalledOnce();
    expect(animationRunner).toHaveBeenCalledTimes(3);
    expect(currentTrack().dataset['phase']).toBe('error');
    expect((fixture.nativeElement.querySelector('#destination') as HTMLInputElement).value).toBe(
      'https://example.com/error',
    );
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();
  });

  it('reveals immediately for reduced motion and missing Web Animations API', () => {
    reducedMotion = true;
    submitAtFormBoundary('https://example.com/reduced');
    http.expectOne('/api/v1/links').flush(response('reduced'));
    fixture.detectChanges();
    expect(animationRunner).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.result.ready')).not.toBeNull();
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('.result'));
    expect(currentTrack().classList.contains('is-stable')).toBe(true);
    expect(getComputedStyle(fixture.nativeElement.querySelector('.cut-seam')).display).toBe('none');

    setDestination('https://example.com/fallback');
    reducedMotion = false;
    submitCurrentForm();
    expect(fixture.nativeElement.querySelectorAll('[data-cut-edge="seam"]')).toHaveLength(1);
    expect(currentTrack().dataset['phase']).toBe('pending');
    expect(currentTrack().classList.contains('is-stable')).toBe(false);
    expect(getComputedStyle(fixture.nativeElement.querySelector('.cut-seam')).display).not.toBe(
      'none',
    );
    http.expectOne('/api/v1/links').flush(response('fallback'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.url').textContent).toContain('/fallback');
    expect(currentTrack().classList.contains('is-stable')).toBe(true);
    expect(getComputedStyle(fixture.nativeElement.querySelector('.cut-seam')).display).toBe('none');
  });

  it('resets a successful stage on edit and retracts an errored retry without clearing the URL', () => {
    submitAtFormBoundary('https://example.com/first');
    http.expectOne('/api/v1/links').flush(response('first'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.result')).not.toBeNull();

    setDestination('https://example.com/retry');
    expect(currentTrack().dataset['phase']).toBe('idle');
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();
    submitCurrentForm();
    const retry = http.expectOne('/api/v1/links');
    expect(currentTrack().dataset['phase']).toBe('pending');
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();

    retry.flush({ code: 'INVALID_DESTINATION' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(currentTrack().dataset['phase']).toBe('error');
    expect((fixture.nativeElement.querySelector('#destination') as HTMLInputElement).value).toBe(
      'https://example.com/retry',
    );
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();
  });

  function submitAtFormBoundary(destination: string): void {
    setDestination(destination);
    submitCurrentForm();
  }

  function setDestination(destination: string): void {
    const input = fixture.nativeElement.querySelector('#destination') as HTMLInputElement;
    input.value = destination;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function submitCurrentForm(): void {
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  function currentTrack(): HTMLElement {
    return fixture.nativeElement.querySelector('.cut-track') as HTMLElement;
  }

  async function settleCompletionFocus(): Promise<void> {
    fixture.detectChanges();
    await flushMicrotasks(3);
    fixture.detectChanges();
  }

  async function settleMotion(): Promise<void> {
    await flushMicrotasks(24);
    fixture.detectChanges();
  }

  async function flushMicrotasks(count: number): Promise<void> {
    for (let index = 0; index < count; index += 1) await Promise.resolve();
  }

  function heightAnimations(element: Element): Keyframe[][] {
    return animationRunner.mock.calls
      .filter(([target, keyframes]) => target === element && (keyframes as Keyframe[])[0]['height'])
      .map(([, keyframes]) => keyframes as Keyframe[]);
  }

  function animationKeyframes(element: Element): Keyframe[] | undefined {
    return animationRunner.mock.calls.find(([target]) => target === element)?.[1] as
      Keyframe[] | undefined;
  }

  function bladeTipDistance(progress: number): number {
    const rotate = ([x, y]: [number, number], angle: number): [number, number] => {
      const radians = (angle * Math.PI) / 180;
      const dx = x - 25;
      const dy = y - 23;
      return [
        25 + dx * Math.cos(radians) - dy * Math.sin(radians),
        23 + dx * Math.sin(radians) + dy * Math.cos(radians),
      ];
    };
    const top = rotate([53, 35], -17 * progress);
    const bottom = rotate([53, 11], 17 * progress);
    return Math.hypot(top[0] - bottom[0], top[1] - bottom[1]);
  }

  function rect(left: number, right: number, width: number, height: number): DOMRect {
    return {
      x: left,
      y: 0,
      top: 0,
      bottom: height,
      left,
      right,
      width,
      height,
      toJSON: () => ({}),
    } as DOMRect;
  }

  it('submits a trimmed destination once and displays a same-origin result', async () => {
    submitAtFormBoundary('  https://example.com/story  ');
    const request = http.expectOne('/api/v1/links');
    expect(request.request.body).toEqual({ destination: 'https://example.com/story' });
    expect(fixture.nativeElement.textContent).toContain('Acortando el enlace');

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
    expect(fixture.nativeElement.textContent).toContain('Introduce una URL de destino.');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('blocks duplicate submits while pending and replaces the prior outcome on retry', () => {
    submitAtFormBoundary('https://example.com/one');
    const first = http.expectOne('/api/v1/links');
    submitCurrentForm();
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

  it('keeps destination validation inline', () => {
    submitAtFormBoundary('https://example.com/story');
    http
      .expectOne('/api/v1/links')
      .flush(
        { code: 'INVALID_DESTINATION', detail: 'database password', traceId: 'secret-trace' },
        { status: 400, statusText: 'Failure' },
      );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('La URL de destino no es válida.');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(notificationMessages()).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain('database password');
    expect(fixture.nativeElement.textContent).not.toContain('secret-trace');
  });

  it.each([
    ['CODE_COLLISION_EXHAUSTED', 'código corto disponible'],
    ['LINK_STORAGE_UNAVAILABLE', 'disponible temporalmente'],
  ])('routes non-validation failure %s to an error toast', (code, message) => {
    submitAtFormBoundary('https://example.com/story');
    http
      .expectOne('/api/v1/links')
      .flush(
        { code, detail: 'database password', traceId: 'secret-trace' },
        { status: 503, statusText: 'Failure' },
      );
    fixture.detectChanges();
    expect(notificationMessages().join(' ')).toContain(message);
    expect(fixture.nativeElement.textContent).toContain('La creación no se completó.');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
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
    expect(notificationMessages().join(' ')).toContain('No pudimos crear');
    expect(fixture.nativeElement.textContent).toContain('La creación no se completó.');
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
    const copy = fixture.nativeElement.querySelector('.copy') as HTMLButtonElement;
    copy.focus();
    copy.click();
    await flushMicrotasks(3);
    fixture.detectChanges();
    expect(writeText).toHaveBeenCalledWith(`${location.origin}/copy-me`);
    expect(notificationMessages()).toContain('Enlace copiado.');
    expect(document.activeElement).toBe(copy);
    expect(currentTrack().classList.contains('is-stable')).toBe(true);
    expect(getComputedStyle(currentTrack()).overflow).toBe('visible');
    expect(
      getComputedStyle(fixture.nativeElement.querySelector('.retained-fragment')).overflow,
    ).toBe('visible');
    expect(getComputedStyle(fixture.nativeElement.querySelector('.offcut-clip')).overflow).toBe(
      'hidden',
    );
    submitAtFormBoundary('https://example.com/retry');
    expect(fixture.nativeElement.textContent).not.toContain('Enlace copiado');
    http.expectOne('/api/v1/links');
  });

  it('renders adjacent accessible SVG actions without textual icon content', () => {
    submitAtFormBoundary('https://example.com/story');
    http.expectOne('/api/v1/links').flush(response('icon-actions'));
    fixture.detectChanges();

    const actions = fixture.nativeElement.querySelector('.result-actions');
    const copy = actions.querySelector('.copy') as HTMLButtonElement;
    const qr = actions.querySelector('.qr') as HTMLButtonElement;
    expect(copy.getAttribute('aria-label')).toBe('Copiar enlace corto');
    expect(qr.getAttribute('aria-label')).toBe('Descargar código QR');
    expect(copy.textContent?.trim()).toBe('');
    expect(qr.textContent?.trim()).toBe('');
    expect(copy.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(qr.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(copy.nextElementSibling).toBe(qr);
  });

  it('downloads a QR directly from the validated public URL and announces success', async () => {
    submitAtFormBoundary('https://example.com/story');
    http
      .expectOne('/api/v1/links')
      .flush(response('qr-download', 'https://runtime.example/r/My-Story'));
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.qr') as HTMLButtonElement).click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(qrDownload).toHaveBeenCalledOnce();
    expect(qrDownload).toHaveBeenCalledWith('https://runtime.example/r/My-Story');
    expect(notificationMessages()).toContain('Código QR descargado.');
    expect(fixture.nativeElement.textContent).not.toContain('Código QR descargado.');
    expect(fixture.nativeElement.querySelector('canvas, img, dialog')).toBeNull();
  });

  it('renders the QR matrix as a PNG download and releases the temporary object URL', async () => {
    const fillRect = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const createObjectUrl = vi.fn(() => 'blob:curtu-qr');
    const revokeObjectUrl = vi.fn();
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    const originalToBlob = HTMLCanvasElement.prototype.toBlob;
    const originalCreateObjectUrl = URL.createObjectURL;
    const originalRevokeObjectUrl = URL.revokeObjectURL;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: vi.fn(() => ({ fillRect, fillStyle: '' })),
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
      configurable: true,
      value: vi.fn((callback: BlobCallback, type?: string) => {
        expect(type).toBe('image/png');
        callback(new Blob(['png'], { type: 'image/png' }));
      }),
    });
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectUrl });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectUrl });

    try {
      await downloadQrPng('https://runtime.example/r/My-Story');
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(fillRect).toHaveBeenCalled();
      expect(createObjectUrl).toHaveBeenCalledWith(expect.any(Blob));
      expect(click).toHaveBeenCalledOnce();
      const clickedAnchor = click.mock.instances[0] as HTMLAnchorElement;
      expect(clickedAnchor.download).toBe('curtu-qr.png');
      expect(clickedAnchor.href).toBe('blob:curtu-qr');
      expect(revokeObjectUrl).toHaveBeenCalledWith('blob:curtu-qr');
    } finally {
      click.mockRestore();
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
        configurable: true,
        value: originalGetContext,
      });
      Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
        configurable: true,
        value: originalToBlob,
      });
      Object.defineProperty(URL, 'createObjectURL', {
        configurable: true,
        value: originalCreateObjectUrl,
      });
      Object.defineProperty(URL, 'revokeObjectURL', {
        configurable: true,
        value: originalRevokeObjectUrl,
      });
    }
  });

  it('announces QR generation failure and allows a retry', async () => {
    qrDownload.mockRejectedValueOnce(new Error('Canvas unavailable'));
    submitAtFormBoundary('https://example.com/story');
    http.expectOne('/api/v1/links').flush(response('qr-failure'));
    fixture.detectChanges();

    const qr = fixture.nativeElement.querySelector('.qr') as HTMLButtonElement;
    qr.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(notificationMessages()).toContain(
      'No pudimos generar el código QR. Inténtalo de nuevo.',
    );
    expect(fixture.nativeElement.textContent).not.toContain('No pudimos generar el código QR');
    expect(qr.disabled).toBe(false);
  });

  it('drops stale QR completion feedback when the result resets', async () => {
    let finishDownload!: () => void;
    qrDownload.mockReturnValueOnce(new Promise<void>((resolve) => (finishDownload = resolve)));
    submitAtFormBoundary('https://example.com/story');
    http.expectOne('/api/v1/links').flush(response('stale-qr'));
    fixture.detectChanges();

    (fixture.nativeElement.querySelector('.qr') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Generando el código QR');

    setDestination('https://example.com/replacement');
    finishDownload();
    await Promise.resolve();
    fixture.detectChanges();

    expect(currentTrack().dataset['phase']).toBe('idle');
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();
    expect(notificationMessages()).not.toContain('Código QR descargado.');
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
    await flushMicrotasks(3);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.url')).not.toBeNull();
    expect(notificationMessages().join(' ')).toContain('manualmente');
  });

  it('uses the document copy fallback when clipboard access is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    const original = document.execCommand;
    document.execCommand = vi.fn(() => true);
    const textareaCount = document.body.querySelectorAll('textarea').length;
    try {
      submitAtFormBoundary('https://example.com/story');
      http.expectOne('/api/v1/links').flush(response('fallback-copy'));
      fixture.detectChanges();
      (fixture.nativeElement.querySelector('.copy') as HTMLButtonElement).click();
      await flushMicrotasks(3);
      fixture.detectChanges();
      expect(document.execCommand).toHaveBeenCalledWith('copy');
      expect(notificationMessages()).toContain('Enlace copiado.');
      expect(document.body.querySelectorAll('textarea')).toHaveLength(textareaCount);
    } finally {
      document.execCommand = original;
    }
  });

  it.each([
    ['returns false', vi.fn(() => false)],
    [
      'throws',
      vi.fn(() => {
        throw new Error('Copy blocked');
      }),
    ],
  ])(
    'announces fallback failure when execCommand %s and removes its textarea',
    async (_, execCommand) => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error('Clipboard blocked')) },
      });
      const original = document.execCommand;
      document.execCommand = execCommand;
      const textareaCount = document.body.querySelectorAll('textarea').length;
      try {
        submitAtFormBoundary('https://example.com/story');
        http.expectOne('/api/v1/links').flush(response('fallback-failure'));
        fixture.detectChanges();
        (fixture.nativeElement.querySelector('.copy') as HTMLButtonElement).click();
        await flushMicrotasks(3);
        fixture.detectChanges();

        expect(document.execCommand).toHaveBeenCalledWith('copy');
        expect(notificationMessages()).toContain(
          'No pudimos copiarlo. Selecciona la URL y cópiala manualmente.',
        );
        expect(document.body.querySelectorAll('textarea')).toHaveLength(textareaCount);
      } finally {
        document.execCommand = original;
      }
    },
  );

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
    const stage = fixture.nativeElement.querySelector('.cutting-stage');
    expect(result.getAttribute('tabindex')).toBe('-1');
    expect(result.getAttribute('aria-live')).toBeNull();
    expect(result.closest('.retained-fragment')).not.toBeNull();
    expect(result.closest('.cutting-stage')).toBe(stage);
    expect(stage.getAttribute('role')).toBe('group');
    expect(fixture.nativeElement.querySelector('.url').textContent).toContain('/wrap-me');
    expect(getComputedStyle(fixture.nativeElement.querySelector('.url')).overflowWrap).toBe(
      'anywhere',
    );
    expect(fixture.nativeElement.querySelector('.copy').type).toBe('button');
    expect(fixture.nativeElement.querySelector('.qr').type).toBe('button');
    expect(fixture.nativeElement.querySelector('.copy').closest('.result')).toBe(result);
    expect(
      getComputedStyle(fixture.nativeElement.querySelector('.offcut-clip')).pointerEvents,
    ).toBe('none');
    expect(getComputedStyle(result).pointerEvents).toBe('auto');
    expect(fixture.nativeElement.textContent).not.toContain('Enlace listo');
    expect(fixture.nativeElement.querySelectorAll('.completion-status')).toHaveLength(1);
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

  it.each(['ab', '-invalid', 'invalid-', 'with space', 'a'.repeat(33)])(
    'blocks backend-invalid alias %s before the POST',
    (value) => {
      TestBed.inject(SessionStore).state.set('active');
      fixture.detectChanges();
      const alias = fixture.nativeElement.querySelector('#alias') as HTMLInputElement;
      alias.value = value;
      alias.dispatchEvent(new Event('input', { bubbles: true }));

      submitAtFormBoundary('https://example.com/story');

      http.expectNone('/api/v1/links');
      expect(alias.getAttribute('aria-invalid')).toBe('true');
      expect(fixture.nativeElement.textContent).toContain('Usa entre 3 y 32');
      expect(fixture.nativeElement.querySelector('.alias-suggestions')).toBeNull();
    },
  );

  it('applies a conflict suggestion without submitting and uses it on explicit retry', () => {
    TestBed.inject(SessionStore).state.set('active');
    fixture.detectChanges();
    const alias = fixture.nativeElement.querySelector('#alias') as HTMLInputElement;
    alias.value = 'My-Story';
    alias.dispatchEvent(new Event('input', { bubbles: true }));
    submitAtFormBoundary('https://example.com/story');
    http
      .expectOne('/api/v1/links')
      .flush({ code: 'ALIAS_CANONICAL_CONFLICT' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();

    const suggestion = fixture.nativeElement.querySelector(
      '.alias-suggestion',
    ) as HTMLButtonElement;
    expect(suggestion.type).toBe('button');
    expect(suggestion.getAttribute('aria-label')).toContain('Usar el alias');
    const suggestedAlias = suggestion.textContent?.trim() as string;
    suggestion.click();
    fixture.detectChanges();

    expect(alias.value).toBe(suggestedAlias);
    expect((fixture.nativeElement.querySelector('#destination') as HTMLInputElement).value).toBe(
      'https://example.com/story',
    );
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.alias-suggestions')).toBeNull();
    expect(document.activeElement).toBe(alias);
    http.expectNone('/api/v1/links');

    submitCurrentForm();
    expect(http.expectOne('/api/v1/links').request.body).toEqual({
      destination: 'https://example.com/story',
      alias: suggestedAlias,
    });
  });

  it.each([
    ['ALIAS_INVALID_FORMAT', '3 y 32', 400],
    ['ALIAS_STRUCTURALLY_FORBIDDEN', 'no se puede usar', 422],
    ['ALIAS_RESERVED', 'no se puede usar', 422],
    ['ALIAS_CANONICAL_CONFLICT', 'no está disponible', 409],
  ])('keeps alias input-correction code %s inline', (code, message, status) => {
    TestBed.inject(SessionStore).state.set('active');
    fixture.detectChanges();
    const alias = fixture.nativeElement.querySelector('#alias') as HTMLInputElement;
    alias.value = 'My-Story';
    alias.dispatchEvent(new Event('input', { bubbles: true }));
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
    expect(fixture.nativeElement.querySelector('.alias-suggestions') !== null).toBe(
      code === 'ALIAS_CANONICAL_CONFLICT',
    );
  });

  it.each([
    ['ALIAS_PERSISTENCE_UNAVAILABLE', 'disponible temporalmente', 503],
    ['ALIAS_PERSISTENCE_FAILURE', 'No pudimos crear', 500],
  ])('routes alias operational failure %s to a toast', (code, message, status) => {
    submitAtFormBoundary('https://example.com/story');
    http
      .expectOne('/api/v1/links')
      .flush(
        { code, detail: 'reservation owner secret', traceId: 'internal' },
        { status, statusText: 'Failure' },
      );
    fixture.detectChanges();
    expect(notificationMessages().join(' ')).toContain(message);
    expect(fixture.nativeElement.textContent).toContain('La creación no se completó.');
    expect(fixture.nativeElement.textContent).not.toContain('reservation owner secret');
  });

  it.each([null, '-1', 'not-a-number', '0', '86401'])(
    'does not wait or retry for unsafe Retry-After %s',
    (retryAfter) => {
      setDestination('https://example.com/preserved');
      submitCurrentForm();
      const request = http.expectOne('/api/v1/links');
      request.flush(
        { code: 'LINK_CREATION_RATE_LIMITED', detail: 'private', traceId: 'secret' },
        {
          status: 429,
          statusText: 'Too Many Requests',
          headers: retryAfter === null ? undefined : { 'Retry-After': retryAfter },
        },
      );
      fixture.detectChanges();

      expect((fixture.nativeElement.querySelector('#destination') as HTMLInputElement).value).toBe(
        'https://example.com/preserved',
      );
      expect(fixture.nativeElement.querySelectorAll('[role="alert"]')).toHaveLength(1);
      expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(false);
      expect(fixture.nativeElement.textContent).not.toContain('private');
      submitCurrentForm();
      http.expectOne('/api/v1/links').flush(response('retry'));
    },
  );

  it('disables submission for a bounded rate-limit wait without updating the announcement', () => {
    setDestination('https://example.com/preserved');
    submitCurrentForm();
    http
      .expectOne('/api/v1/links')
      .flush(
        { code: 'LINK_CREATION_RATE_LIMITED' },
        { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '30' } },
      );
    fixture.detectChanges();

    const message = fixture.nativeElement.querySelector('[role="alert"]').textContent;
    expect(fixture.nativeElement.querySelector('button[type="submit"]').disabled).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('[role="alert"]')).toHaveLength(1);
    submitCurrentForm();
    http.expectNone('/api/v1/links');
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toBe(message);
  });

  function notificationMessages(): string[] {
    return TestBed.inject(NotificationStore)
      .notifications()
      .map((notification) => notification.message);
  }
});
