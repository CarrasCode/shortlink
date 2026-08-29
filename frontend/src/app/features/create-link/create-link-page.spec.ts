import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { gsap } from 'gsap';

import { CreateLinkPage, QR_DOWNLOAD, downloadQrPng } from './create-link-page';
import { SessionStore } from '../auth/session-store';
import {
  CUTTER_GSAP_LOADER,
  CUTTER_REDUCED_MOTION,
  SCISSOR_CLOSE_ANGLE,
  SCISSOR_PIVOT,
  splitMaterial,
} from './cutting-scissors';
import { CUTTER_AUDIO_FACTORY, CutterAudio } from './cutting-scissors-audio';
import { NotificationStore } from '../../shared/notifications/notification-store';

describe('CreateLinkPage', () => {
  let fixture: ComponentFixture<CreateLinkPage>;
  let http: HttpTestingController;
  let qrDownload: ReturnType<typeof vi.fn>;
  let reducedMotion: boolean;
  let cutterAudio: Record<keyof CutterAudio, ReturnType<typeof vi.fn>>;
  let cutterAudioFactory: ReturnType<typeof vi.fn>;
  let gsapLoader: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    gsap.globalTimeline.timeScale(100);
    qrDownload = vi.fn().mockResolvedValue(undefined);
    reducedMotion = true;
    cutterAudio = {
      prepare: vi.fn(),
      play: vi.fn(),
      silence: vi.fn(),
      close: vi.fn(),
    };
    cutterAudioFactory = vi.fn(() => cutterAudio);
    gsapLoader = vi.fn(() => Promise.resolve(gsap));
    await TestBed.configureTestingModule({
      imports: [CreateLinkPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: CUTTER_REDUCED_MOTION, useFactory: () => () => reducedMotion },
        { provide: CUTTER_GSAP_LOADER, useFactory: () => gsapLoader },
        { provide: CUTTER_AUDIO_FACTORY, useFactory: () => cutterAudioFactory },
        { provide: QR_DOWNLOAD, useFactory: () => qrDownload },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CreateLinkPage);
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(NotificationStore).clear();
    fixture.detectChanges();
  });

  afterEach(() => {
    gsap.globalTimeline.clear();
    TestBed.inject(NotificationStore).clear();
    http.verify();
  });

  const response = (code: string, publicUrl = `${location.origin}/${code}`) => ({
    code,
    expiresAt: '2030-01-01T00:00:00Z',
    alias: null,
    publicUrl,
  });

  it('uses fully Spanish hero copy and limits the analytics claim to saved account links', () => {
    expect(fixture.nativeElement.textContent).toContain('Enlaces largos. Curtu los deja cortos.');
    expect(fixture.nativeElement.textContent).toContain(
      'Consulta la actividad de los enlaces guardados en tu cuenta.',
    );
  });

  it('offers the anonymous Chromium extension through the Chrome Web Store', () => {
    const cta = fixture.nativeElement.querySelector('.extension-cta') as HTMLAnchorElement;

    expect(fixture.nativeElement.querySelector('.browser-extension').textContent).toContain(
      'Acorta enlaces sin cambiar de pestaña.',
    );
    expect(cta.textContent).toContain('Instalar desde Chrome Web Store');
    expect(cta.getAttribute('href')).toBe(
      'https://chromewebstore.google.com/detail/ngdecgeemnijlndblekddaenphllpgli?utm_source=item-share-cb',
    );
    expect(cta.getAttribute('target')).toBe('_blank');
    expect(cta.getAttribute('rel')?.split(' ')).toEqual(
      expect.arrayContaining(['noopener', 'noreferrer']),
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

  it('warms GSAP once across destination focus and paste', async () => {
    reducedMotion = false;
    const input = fixture.nativeElement.querySelector('#destination') as HTMLInputElement;

    input.dispatchEvent(new FocusEvent('focus'));
    input.dispatchEvent(new Event('paste'));
    await flushMicrotasks(2);

    expect(gsapLoader).toHaveBeenCalledOnce();
  });

  it('loads GSAP on submit without prior focus or paste', async () => {
    reducedMotion = false;

    submitAtFormBoundary('https://example.com/autofill');
    await flushMicrotasks(2);

    expect(gsapLoader).toHaveBeenCalledOnce();
    http.expectOne('/api/v1/links');
  });

  it('never loads GSAP for reduced motion, including submit', () => {
    const input = fixture.nativeElement.querySelector('#destination') as HTMLInputElement;
    input.dispatchEvent(new FocusEvent('focus'));
    input.dispatchEvent(new Event('paste'));
    submitAtFormBoundary('https://example.com/reduced-no-load');

    expect(gsapLoader).not.toHaveBeenCalled();
    http.expectOne('/api/v1/links').flush(response('reduced-no-load'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.result.ready')).not.toBeNull();
  });

  it.each(['success', 'failure'] as const)(
    'continues through %s when GSAP loading fails and caches the failure',
    async (outcome) => {
      reducedMotion = false;
      gsapLoader.mockRejectedValue(new Error('Chunk unavailable'));
      submitAtFormBoundary(`https://example.com/load-${outcome}`);
      const request = http.expectOne('/api/v1/links');
      if (outcome === 'success') request.flush(response('without-gsap'));
      else request.flush({}, { status: 500, statusText: 'Server Error' });
      await flushMicrotasks(4);
      fixture.detectChanges();

      expect(currentTrack().dataset['phase']).toBe(outcome === 'success' ? 'success' : 'error');
      expect(gsapLoader).toHaveBeenCalledOnce();
      const input = fixture.nativeElement.querySelector('#destination') as HTMLInputElement;
      input.dispatchEvent(new FocusEvent('focus'));
      input.dispatchEvent(new Event('paste'));
      expect(gsapLoader).toHaveBeenCalledOnce();
      expect(gsap.globalTimeline.getChildren(true, true, true)).toHaveLength(0);
    },
  );

  it('does not create a timeline when a cancelled cycle finishes loading GSAP', async () => {
    reducedMotion = false;
    let resolveGsap!: (engine: typeof gsap) => void;
    gsapLoader.mockReturnValue(new Promise((resolve) => (resolveGsap = resolve)));
    submitAtFormBoundary('https://example.com/cancel-during-load');
    const request = http.expectOne('/api/v1/links');

    setDestination('https://example.com/replacement');
    resolveGsap(gsap);
    await flushMicrotasks(4);

    expect(request.cancelled).toBe(true);
    expect(currentTrack().dataset['phase']).toBe('idle');
    expect(gsap.globalTimeline.getChildren(true, true, true)).toHaveLength(0);
  });

  it('does not create a timeline when a destroyed cutter finishes loading GSAP', async () => {
    reducedMotion = false;
    let resolveGsap!: (engine: typeof gsap) => void;
    gsapLoader.mockReturnValue(new Promise((resolve) => (resolveGsap = resolve)));
    submitAtFormBoundary('https://example.com/destroy-during-load');
    const request = http.expectOne('/api/v1/links');

    fixture.destroy();
    resolveGsap(gsap);
    await flushMicrotasks(4);

    expect(request.cancelled).toBe(true);
    expect(gsap.globalTimeline.getChildren(true, true, true)).toHaveLength(0);
  });

  it('keeps alias presentation host-neutral while preserving the API-provided result', () => {
    expect(fixture.nativeElement.textContent).toContain('Ejemplo ilustrativo');
    expect(fixture.nativeElement.textContent).toContain('/a83Jk');
    expect(fixture.nativeElement.textContent).toContain('/r/github');
    expect(fixture.nativeElement.textContent).not.toContain('curtu.link');

    activateRootOptions();
    expect(fixture.nativeElement.querySelector('#create-link-advanced-alias')).not.toBeNull();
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
    activateRootOptions();
    const alias = fixture.nativeElement.querySelector(
      '#create-link-advanced-alias',
    ) as HTMLInputElement;
    alias.value = 'first-alias';
    alias.dispatchEvent(new Event('input', { bubbles: true }));

    submitAtFormBoundary('https://example.com/story');
    const first = http.expectOne('/api/v1/links');
    expect(first.request.body).toEqual({
      destination: 'https://example.com/story',
      alias: 'first-alias',
      expirationPolicy: 'THIRTY_DAYS',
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
      expirationPolicy: 'THIRTY_DAYS',
    });
    second.flush(response('second', `${location.origin}/r/second-alias`));
  });

  it('re-measures fragments and creates an isolated GSAP cycle for every retry', async () => {
    reducedMotion = false;
    let offset = 100;
    let measurementCount = 0;
    const cycles: string[] = [];
    const measurementsPerCycle: number[] = [];
    const rectSpy = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        if (this.classList.contains('url-piece')) {
          measurementCount += 1;
          const siblings = [...(this.parentElement?.children ?? [])];
          const index = siblings.indexOf(this);
          const left = offset + index * 40;
          return rect(left, left + 36, 36, 52);
        }
        return rect(0, 500, 500, 72);
      });

    try {
      for (let index = 0; index < 3; index += 1) {
        if (index === 0) submitAtFormBoundary('https://example.com/cycle-1/path');
        else {
          offset += 35;
          setDestination(`https://example.com/cycle-${index + 1}/path`);
          submitCurrentForm();
        }
        await waitForAnimationSetup();

        const track = currentTrack();
        cycles.push(track.dataset['motionCycle'] as string);
        measurementsPerCycle.push(measurementCount);

        http.expectOne('/api/v1/links').flush(response(`cycle-${index + 1}`));
        await settleGsap();
        expect(fixture.nativeElement.querySelector('.url').textContent).toContain(
          `/cycle-${index + 1}`,
        );
      }
    } finally {
      rectSpy.mockRestore();
    }

    expect(new Set(cycles).size).toBe(3);
    expect(measurementsPerCycle[0]).toBeGreaterThan(0);
    expect(measurementsPerCycle[1]).toBeGreaterThan(measurementsPerCycle[0]);
    expect(measurementsPerCycle[2]).toBeGreaterThan(measurementsPerCycle[1]);
  });

  it('cancels an authenticated cycle when its alias changes and retries with fresh material', () => {
    activateRootOptions();
    const alias = fixture.nativeElement.querySelector(
      '#create-link-advanced-alias',
    ) as HTMLInputElement;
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
    expect(http.expectOne('/api/v1/links').request.body).toEqual({
      destination: 'https://example.com/story',
      alias: 'replacement',
      expirationPolicy: 'THIRTY_DAYS',
    });
  });

  it('scales the number of cuts with the displayed URL length', () => {
    expect(splitMaterial('https://example.com/a')).toHaveLength(2);
    expect(splitMaterial(`https://example.com/${'a'.repeat(30)}`)).toHaveLength(3);
    expect(splitMaterial(`https://example.com/${'a'.repeat(70)}`)).toHaveLength(4);
    expect(splitMaterial(`https://${'a'.repeat(70)}.com`)).toHaveLength(4);
  });

  it('places a one-cut carriage invisibly at its only seam before revealing it', async () => {
    reducedMotion = false;
    gsap.globalTimeline.pause();
    const surfaceWidth = 600;
    const carriageWidth = 56;
    const seam = 420;
    const targetX = seam - carriageWidth * (61 / 110);
    const carriageStartX = surfaceWidth - carriageWidth;
    const rectSpy = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        if (this.classList.contains('url-piece')) {
          const index = [...(this.parentElement?.children ?? [])].indexOf(this);
          const left = index === 0 ? 90 : seam;
          return positionedRect(left, 0, 100, 52);
        }
        if (this.classList.contains('scissor-carriage'))
          return positionedRect(0, 64, carriageWidth, 93);
        return positionedRect(0, 0, surfaceWidth, 164);
      });

    try {
      submitAtFormBoundary('https://example.com/a');
      await waitForAnimationSetup();
      const carriage = fixture.nativeElement.querySelector('.scissor-carriage') as HTMLElement;
      const pieces = [...fixture.nativeElement.querySelectorAll('.url-piece')] as HTMLElement[];
      const request = http.expectOne('/api/v1/links');
      const initialPlacement = nestedTweensFor(carriage).find(
        (tween) =>
          tween.duration() === 0 &&
          tween.vars['autoAlpha'] === 0 &&
          typeof tween.vars['x'] === 'number',
      );

      expect(initialPlacement?.vars['x']).toBeCloseTo(targetX, 5);
      expect(initialPlacement?.vars['x']).not.toBeCloseTo(carriageStartX, 5);
      expect(pieces.map((piece) => piece.style.flexGrow)).toEqual(['19', '2']);
      expect(travelTweensFor(carriage)).toHaveLength(0);

      request.flush(response('one-cut'));
      await flushMicrotasks(4);
      fixture.detectChanges();
      const onlyVisit = travelTweensFor(carriage);
      expect(onlyVisit).toHaveLength(1);
      expect(onlyVisit[0].vars['x']).toBeCloseTo(targetX, 5);
      expect(onlyVisit[0].vars['x']).not.toBeCloseTo(carriageStartX, 5);
      assertPivotAndBounds(onlyVisit, [seam], carriageWidth, surfaceWidth);
      await settleGsap();
      expect(fixture.nativeElement.querySelector('.url').textContent).toContain('/one-cut');
    } finally {
      gsap.globalTimeline.resume();
      rectSpy.mockRestore();
    }
  });

  it('reaches every snapped seam before detaching its offcut', async () => {
    reducedMotion = false;
    gsap.globalTimeline.pause();
    const surfaceWidth = 600;
    const carriageWidth = 56;
    const pieceLefts = [90, 210, 330, 450];
    const rectSpy = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        if (this.classList.contains('url-piece')) {
          const index = [...(this.parentElement?.children ?? [])].indexOf(this);
          const left = pieceLefts[index];
          return rect(left, left + 100, 100, 52);
        }
        if (this.classList.contains('scissor-carriage'))
          return positionedRect(0, 64, carriageWidth, 93);
        return positionedRect(0, 0, surfaceWidth, 164);
      });

    try {
      submitAtFormBoundary(`https://example.com/${'a'.repeat(70)}`);
      await waitForAnimationSetup();
      const request = http.expectOne('/api/v1/links');
      const carriage = fixture.nativeElement.querySelector('.scissor-carriage') as HTMLElement;
      const scissors = fixture.nativeElement.querySelector('.scissors') as SVGElement;
      const pieces = [...fixture.nativeElement.querySelectorAll('.url-piece')] as HTMLElement[];
      const expectedSeams = pieceLefts.slice(1).reverse();
      const expectedXs = expectedSeams.map((seam) => seam - carriageWidth * (61 / 110));
      const preliminaryVisits = travelTweensFor(carriage);
      const initialPlacement = nestedTweensFor(carriage).find(
        (tween) =>
          tween.duration() === 0 &&
          tween.vars['autoAlpha'] === 0 &&
          typeof tween.vars['x'] === 'number',
      );

      expect(initialPlacement?.vars['x']).toBeCloseTo(expectedXs[0], 5);
      expect(preliminaryVisits.map((tween) => tween.vars['x'])).toEqual(expectedXs.slice(0, 2));
      expect(preliminaryVisits[0].vars['x']).toBeCloseTo(expectedXs[0], 5);
      expect(preliminaryVisits.slice(1).map((tween) => tween.vars['x'])).toEqual([expectedXs[1]]);
      expect(expectedXs[0]).toBeGreaterThan(expectedXs[1]);
      assertPivotAndBounds(
        preliminaryVisits,
        expectedSeams.slice(0, 2),
        carriageWidth,
        surfaceWidth,
      );
      assertTravelPrecedesDetach(preliminaryVisits, [pieces[3], pieces[2]]);
      expect(
        nestedTweensFor(scissors).filter(
          (tween) => tween.vars['x'] !== undefined || tween.vars['rotation'] !== undefined,
        ),
      ).toHaveLength(0);

      request.flush(response('all-seams'));
      await advanceFiniteGsap();
      const finalVisit = travelTweensFor(carriage).at(-1);
      expect(finalVisit?.vars['x']).toBe(expectedXs[2]);
      assertPivotAndBounds(
        finalVisit ? [finalVisit] : [],
        [expectedSeams[2]],
        carriageWidth,
        surfaceWidth,
      );
      assertTravelPrecedesDetach(finalVisit ? [finalVisit] : [], [pieces[1]]);
      await settleGsap();
    } finally {
      gsap.globalTimeline.resume();
      rectSpy.mockRestore();
    }
  });

  it.each([
    { label: 'desktop', surfaceWidth: 600, carriageWidth: 56, seams: [470, 340, 210] },
    { label: 'narrow', surfaceWidth: 300, carriageWidth: 47, seams: [260, 190, 120] },
  ])(
    'keeps the full carriage inside the $label lane at every seam',
    async ({ surfaceWidth, carriageWidth, seams }) => {
      reducedMotion = false;
      const pieceLefts = [55, ...seams.slice().reverse()];
      const rectSpy = vi
        .spyOn(Element.prototype, 'getBoundingClientRect')
        .mockImplementation(function (this: Element) {
          if (this.classList.contains('url-piece')) {
            const index = [...(this.parentElement?.children ?? [])].indexOf(this);
            return positionedRect(pieceLefts[index], 0, 65, 52);
          }
          if (this.classList.contains('scissor-carriage'))
            return positionedRect(0, 64, carriageWidth, 93);
          return positionedRect(0, 0, surfaceWidth, 164);
        });

      try {
        submitAtFormBoundary(`https://example.com/${'bounds/'.repeat(12)}`);
        await waitForAnimationSetup();
        const request = http.expectOne('/api/v1/links');
        const carriage = fixture.nativeElement.querySelector('.scissor-carriage') as HTMLElement;
        const visits = [...travelTweensFor(carriage)];
        request.flush(response(`bounds-${surfaceWidth}`));
        await advanceFiniteGsap();
        const finalVisit = travelTweensFor(carriage).at(-1);
        if (finalVisit) visits.push(finalVisit);

        expect(visits).toHaveLength(3);
        assertPivotAndBounds(visits, seams, carriageWidth, surfaceWidth);
        expect(64).toBeGreaterThanOrEqual(0);
        expect(64 + 93).toBeLessThanOrEqual(164);
        await settleGsap();
      } finally {
        rectSpy.mockRestore();
      }
    },
  );

  it('rebuilds piece and seam targets for two consecutive successful submissions', async () => {
    reducedMotion = false;
    let run = 0;
    const offsets = [80, 125];
    const rectSpy = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        if (this.classList.contains('url-piece')) {
          const index = [...(this.parentElement?.children ?? [])].indexOf(this);
          const left = offsets[run] + index * 95;
          return positionedRect(left, 0, 80, 52);
        }
        if (this.classList.contains('scissor-carriage')) return positionedRect(0, 64, 56, 93);
        return positionedRect(0, 0, 600, 164);
      });

    try {
      submitAtFormBoundary(`https://example.com/${'first/'.repeat(12)}`);
      await waitForAnimationSetup();
      const carriage = fixture.nativeElement.querySelector('.scissor-carriage') as HTMLElement;
      expect(fixture.nativeElement.querySelectorAll('.url-piece')).toHaveLength(4);
      const firstPreliminary = travelTweensFor(carriage).map((tween) => tween.vars['x']);
      http.expectOne('/api/v1/links').flush(response('first-success'));
      await advanceFiniteGsap();
      const firstFinal = travelTweensFor(carriage).at(-1)?.vars['x'];
      await settleGsap();

      setDestination(`https://example.com/${'second/'.repeat(5)}`);
      expect(carriage.style.cssText).toBe('');
      run = 1;
      submitCurrentForm();
      await waitForAnimationSetup();

      expect(fixture.nativeElement.querySelectorAll('.url-piece')).toHaveLength(3);
      expect(getComputedStyle(fixture.nativeElement.querySelector('.paper-strip')).visibility).toBe(
        'visible',
      );
      const secondPreliminary = travelTweensFor(carriage).map((tween) => tween.vars['x']);
      http.expectOne('/api/v1/links').flush(response('second-success'));
      await advanceFiniteGsap();
      const secondFinal = travelTweensFor(carriage).at(-1)?.vars['x'];
      await settleGsap();

      expect([...firstPreliminary, firstFinal]).toHaveLength(3);
      expect([...secondPreliminary, secondFinal]).toHaveLength(2);
      expect(secondPreliminary).not.toEqual(firstPreliminary);
      expect(fixture.nativeElement.querySelector('.url').textContent).toContain('/second-success');
    } finally {
      rectSpy.mockRestore();
    }
  });

  it('closes both rigid scissor halves around their shared pivot', async () => {
    reducedMotion = false;
    submitAtFormBoundary('https://example.com/one/two/three?source=test');
    await waitForAnimationSetup();
    const upperHalf = fixture.nativeElement.querySelector('.scissor-upper-half') as SVGGElement;
    const lowerHalf = fixture.nativeElement.querySelector('.scissor-lower-half') as SVGGElement;
    const upperClose = nestedTweensFor(upperHalf).find(
      (tween) => typeof tween.vars['rotation'] === 'function',
    );
    const lowerClose = nestedTweensFor(lowerHalf).find(
      (tween) => typeof tween.vars['rotation'] === 'function',
    );
    const rotationForHalf = upperClose?.vars['rotation'] as
      ((halfIndex: number) => number) | undefined;
    const radians = (SCISSOR_CLOSE_ANGLE * Math.PI) / 180;
    const rotateY = (x: number, y: number, angle: number) =>
      SCISSOR_PIVOT.y +
      (x - SCISSOR_PIVOT.x) * Math.sin(angle) +
      (y - SCISSOR_PIVOT.y) * Math.cos(angle);
    const openGap = 89 - 17;
    const closedGap = rotateY(169, 89, -radians) - rotateY(168, 17, radians);

    expect(upperClose).toBeDefined();
    expect(lowerClose).toBe(upperClose);
    expect(rotationForHalf?.(0)).toBe(SCISSOR_CLOSE_ANGLE);
    expect(rotationForHalf?.(1)).toBe(-SCISSOR_CLOSE_ANGLE);
    expect(upperClose?.vars['repeat']).toBe(1);
    expect(lowerClose?.vars['repeat']).toBe(1);
    expect(upperClose?.vars['yoyo']).toBe(true);
    expect(lowerClose?.vars['yoyo']).toBe(true);
    expect(upperClose?.vars['svgOrigin']).toBe(`${SCISSOR_PIVOT.x} ${SCISSOR_PIVOT.y}`);
    expect(lowerClose?.vars['svgOrigin']).toBe(`${SCISSOR_PIVOT.x} ${SCISSOR_PIVOT.y}`);
    expect(upperHalf.querySelectorAll('.blade, .handle')).toHaveLength(2);
    expect(lowerHalf.querySelectorAll('.blade, .handle')).toHaveLength(2);
    expect(closedGap).toBeGreaterThan(0);
    expect(closedGap).toBeLessThan(openGap * 0.45);
    http.expectOne('/api/v1/links');
  });

  it.each([
    ['one cut', 'https://example.com/a', ['final']],
    ['two cuts', `https://example.com/${'segment/'.repeat(4)}`, ['light', 'final']],
    ['three cuts', `https://example.com/${'segment/'.repeat(8)}`, ['light', 'light', 'final']],
  ])('plays the exact ordered cut sounds for %s', async (_label, destination, expected) => {
    reducedMotion = false;
    submitAtFormBoundary(destination as string);

    expect(cutterAudio.prepare).toHaveBeenCalledOnce();
    expect(splitMaterial(destination as string)).toHaveLength((expected as string[]).length + 1);
    http.expectOne('/api/v1/links').flush(response('audio-sequence'));
    await settleGsap();

    expect(cutterAudio.play.mock.calls.map(([sound]) => sound)).toEqual(expected);
  });

  it('fires the final clack at blade closure before the final fragment departs', async () => {
    reducedMotion = false;
    submitAtFormBoundary('https://example.com/final-sound');
    await waitForAnimationSetup();
    http.expectOne('/api/v1/links').flush(response('final-sound'));
    fixture.detectChanges();
    await flushMicrotasks(4);

    const upperHalf = fixture.nativeElement.querySelector('.scissor-upper-half') as SVGGElement;
    const piece = fixture.nativeElement.querySelector('.offcut-fragment') as HTMLElement;
    const close = nestedTweensFor(upperHalf).find(
      (tween) => typeof tween.vars['rotation'] === 'function',
    );
    const departure = nestedTweensFor(piece).find((tween) => tween.vars['autoAlpha'] === 0);
    const atBladeClosure = close?.vars['onRepeat'] as (() => void) | undefined;

    expect(atBladeClosure).toBeTypeOf('function');
    expect(cutterAudio.play).not.toHaveBeenCalled();
    atBladeClosure?.();
    expect(cutterAudio.play).toHaveBeenCalledOnce();
    expect(cutterAudio.play).toHaveBeenCalledWith('final');
    expect((close?.startTime() ?? 0) + (close?.duration() ?? 0)).toBeLessThan(
      departure?.startTime() ?? 0,
    );
  });

  it('exposes an accessible sound toggle and suppresses every cut while muted', async () => {
    reducedMotion = false;
    submitAtFormBoundary(`https://example.com/${'segment/'.repeat(8)}`);
    const toggle = fixture.nativeElement.querySelector('.cut-sound-toggle') as HTMLButtonElement;

    expect(toggle.type).toBe('button');
    expect(toggle.getAttribute('aria-label')).toBe('Sonido de corte activado');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    cutterAudio.silence.mockClear();
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-label')).toBe('Sonido de corte desactivado');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(cutterAudio.silence).toHaveBeenCalledOnce();

    http.expectOne('/api/v1/links').flush(response('muted-result'));
    await settleGsap();
    expect(cutterAudio.play).not.toHaveBeenCalled();
  });

  it('keeps completion and focus intact when audio operations are unavailable', async () => {
    reducedMotion = false;
    cutterAudio.prepare.mockImplementation(() => {
      throw new Error('Audio unavailable');
    });
    cutterAudio.play.mockImplementation(() => {
      throw new Error('Audio denied');
    });

    submitAtFormBoundary('https://example.com/unavailable-audio');
    http.expectOne('/api/v1/links').flush(response('silent-success'));
    await settleGsap();

    const result = fixture.nativeElement.querySelector('.result.ready');
    expect(result).not.toBeNull();
    expect(document.activeElement).toBe(result);
    expect(cutterAudio.play).toHaveBeenCalledOnce();
  });

  it('suppresses stale cut callbacks and reuses audio for a clean retry', async () => {
    reducedMotion = false;
    submitAtFormBoundary(`https://example.com/${'stale/'.repeat(12)}`);
    await waitForAnimationSetup();
    const firstRequest = http.expectOne('/api/v1/links');
    const upperHalf = fixture.nativeElement.querySelector('.scissor-upper-half') as SVGGElement;
    const staleClose = nestedTweensFor(upperHalf).find(
      (tween) => typeof tween.vars['rotation'] === 'function',
    );
    const staleCallback = staleClose?.vars['onRepeat'] as (() => void) | undefined;
    expect(staleCallback).toBeTypeOf('function');
    cutterAudio.play.mockClear();

    setDestination('https://example.com/retry-audio');
    staleCallback?.();
    expect(firstRequest.cancelled).toBe(true);
    expect(cutterAudio.play).not.toHaveBeenCalled();

    submitCurrentForm();
    http.expectOne('/api/v1/links').flush(response('retry-audio'));
    await settleGsap();
    expect(cutterAudio.play.mock.calls.map(([sound]) => sound)).toEqual(['final']);
    expect(cutterAudioFactory).toHaveBeenCalledOnce();
    expect(cutterAudio.prepare).toHaveBeenCalledTimes(2);
  });

  it('reveals immediately for reduced motion and starts a clean animated retry', async () => {
    submitAtFormBoundary('https://example.com/reduced');
    http.expectOne('/api/v1/links').flush(response('reduced'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.result.ready')).not.toBeNull();
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('.result'));
    expect(currentTrack().classList.contains('is-stable')).toBe(true);
    expect(currentTrack().style.height).toBe('');
    expect(getComputedStyle(currentTrack()).minHeight).toBe('0px');
    expect(getComputedStyle(fixture.nativeElement.querySelector('.result-slot')).position).toBe(
      'relative',
    );
    expect(nestedTweensFor(fixture.nativeElement.querySelector('.scissor-carriage'))).toHaveLength(
      0,
    );
    expect(cutterAudio.play).not.toHaveBeenCalled();

    setDestination('https://example.com/animated-retry');
    expect(currentTrack().style.height).toBe('');
    reducedMotion = false;
    submitCurrentForm();
    expect(currentTrack().dataset['phase']).toBe('pending');
    expect(currentTrack().classList.contains('is-stable')).toBe(false);
    expect(getComputedStyle(currentTrack()).minHeight).not.toBe('0px');
    expect(getComputedStyle(fixture.nativeElement.querySelector('.result-slot')).position).toBe(
      'absolute',
    );
    http.expectOne('/api/v1/links').flush(response('animated-retry'));
    await settleGsap();
    expect(fixture.nativeElement.querySelector('.url').textContent).toContain('/animated-retry');
  });

  it.each(['success', 'failure'] as const)(
    'stops pending animation when reduced motion turns on before %s',
    async (outcome) => {
      reducedMotion = false;
      submitAtFormBoundary(`https://example.com/reduced-during-${outcome}`);
      const request = http.expectOne('/api/v1/links');
      await waitForAnimationSetup();
      const carriage = fixture.nativeElement.querySelector('.scissor-carriage') as HTMLElement;
      expect(nestedTweensFor(carriage).length).toBeGreaterThan(0);

      reducedMotion = true;
      if (outcome === 'success') request.flush(response('reduced-during-pending'));
      else request.flush({}, { status: 500, statusText: 'Server Error' });
      await flushMicrotasks(4);
      fixture.detectChanges();

      expect(nestedTweensFor(carriage)).toHaveLength(0);
      expect(currentTrack().dataset['phase']).toBe(outcome === 'success' ? 'success' : 'error');
    },
  );

  it('resets a completed stage and preserves the URL through an errored retry', () => {
    submitAtFormBoundary('https://example.com/first');
    http.expectOne('/api/v1/links').flush(response('first'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.result.ready')).not.toBeNull();

    setDestination('https://example.com/retry');
    expect(currentTrack().dataset['phase']).toBe('idle');
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();
    submitCurrentForm();
    http
      .expectOne('/api/v1/links')
      .flush({ code: 'INVALID_DESTINATION' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(currentTrack().dataset['phase']).toBe('error');
    expect((fixture.nativeElement.querySelector('#destination') as HTMLInputElement).value).toBe(
      'https://example.com/retry',
    );
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();
  });

  it('keeps the cutting surface out of layout until a valid submission starts', () => {
    const stage = fixture.nativeElement.querySelector('.cutting-stage') as HTMLElement;
    const toggle = fixture.nativeElement.querySelector('.cut-sound-toggle') as HTMLButtonElement;
    expect(getComputedStyle(stage).display).not.toBe('none');
    expect(stage.getBoundingClientRect().height).toBe(0);
    expect(getComputedStyle(currentTrack()).display).toBe('none');
    expect(getComputedStyle(toggle).display).toBe('grid');
    expect(toggle.getAttribute('aria-label')).toBe('Sonido de corte activado');

    submitAtFormBoundary(`https://example.com/${'readable-path/'.repeat(12)}`);

    expect(getComputedStyle(stage).display).not.toBe('none');
    expect(
      getComputedStyle(fixture.nativeElement.querySelector('app-cutting-scissors')).display,
    ).not.toBe('none');
    const pieces = [...fixture.nativeElement.querySelectorAll('.url-piece')].map(
      (piece: Element) => piece.textContent?.trim() ?? '',
    );
    expect(pieces).toHaveLength(4);
    expect(pieces.join('').length).toBeLessThanOrEqual(96);
    expect(pieces.join('').endsWith('…')).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('.scissors .handle')).toHaveLength(2);
    http.expectOne('/api/v1/links');
  });

  it('finishes a fast response through the final cut before revealing and focusing the result', async () => {
    reducedMotion = false;
    submitAtFormBoundary('https://example.com/fast/result');
    http.expectOne('/api/v1/links').flush(response('fast-result'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.result.ready')).toBeNull();
    expect(currentTrack().classList.contains('is-stable')).toBe(false);
    await settleGsap();

    const result = fixture.nativeElement.querySelector('.result.ready');
    expect(result).not.toBeNull();
    expect(document.activeElement).toBe(result);
    expect(fixture.nativeElement.querySelector('.completion-status')).not.toBeNull();
    expect(currentTrack().classList.contains('is-stable')).toBe(true);
    expect(getComputedStyle(currentTrack()).overflow).toBe('visible');
    expect(getComputedStyle(fixture.nativeElement.querySelector('.paper-strip')).visibility).toBe(
      'hidden',
    );
    expect(getComputedStyle(fixture.nativeElement.querySelector('.scissors')).visibility).toBe(
      'hidden',
    );
    expect(fixture.nativeElement.querySelector('.result-slot').textContent).not.toContain(
      'https://example.com/fast/result',
    );
  });

  it('collapses the pending lane continuously to the natural result height', async () => {
    reducedMotion = false;
    const pendingHeight = 164;
    const resultHeight = 86;
    const originalRect = Element.prototype.getBoundingClientRect;
    const rectSpy = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        if (this.classList.contains('url-piece')) {
          const index = [...(this.parentElement?.children ?? [])].indexOf(this);
          return positionedRect(90 + index * 95, 0, 80, 52);
        }
        if (this.classList.contains('scissor-carriage')) return positionedRect(0, 64, 56, 93);
        if (this.classList.contains('result')) return positionedRect(0, 0, 600, resultHeight);
        if (this.classList.contains('cut-track')) {
          const inlineHeight = Number.parseFloat((this as HTMLElement).style.height);
          const height = Number.isFinite(inlineHeight) ? inlineHeight : pendingHeight;
          return positionedRect(0, 0, 600, height);
        }
        return originalRect.call(this);
      });

    try {
      submitAtFormBoundary('https://example.com/collapse');
      const track = currentTrack();
      expect(track.getBoundingClientRect().height).toBe(pendingHeight);
      expect(getComputedStyle(track).minHeight).not.toBe('0px');

      await waitForAnimationSetup();
      http.expectOne('/api/v1/links').flush(response('compact-result'));
      fixture.detectChanges();
      await flushMicrotasks(4);
      await advanceFiniteGsap();

      const collapse = nestedTweensFor(track).find(
        (tween) => tween.duration() > 0 && typeof tween.vars['height'] === 'number',
      );
      const targetHeight = collapse?.vars['height'] as number;
      expect(targetHeight).toBeGreaterThanOrEqual(resultHeight);
      expect(targetHeight).toBeLessThan(pendingHeight);
      expect(getComputedStyle(track).minHeight).toBe('0px');

      collapse?.progress(0.01);
      expect(Number.parseFloat(track.style.height)).toBeGreaterThan(pendingHeight - 1);
      collapse?.progress(0.49);
      const beforeMidpoint = Number.parseFloat(track.style.height);
      collapse?.progress(0.51);
      const afterMidpoint = Number.parseFloat(track.style.height);
      expect(beforeMidpoint).toBeLessThan(pendingHeight);
      expect(afterMidpoint).toBeGreaterThan(targetHeight);
      expect(beforeMidpoint - afterMidpoint).toBeLessThan((pendingHeight - targetHeight) * 0.1);

      await settleGsap();
      expect(track.classList.contains('is-stable')).toBe(true);
      expect(track.style.height).toBe('');
      expect(getComputedStyle(fixture.nativeElement.querySelector('.paper-strip')).display).toBe(
        'none',
      );
      expect(getComputedStyle(fixture.nativeElement.querySelector('.result-slot')).position).toBe(
        'relative',
      );
    } finally {
      rectSpy.mockRestore();
    }
  });

  it('keeps waiting motion bounded by the request and reveals after a slow response', async () => {
    reducedMotion = false;
    submitAtFormBoundary('https://example.com/slow/result');
    const request = http.expectOne('/api/v1/links');
    await settleGsap();

    expect(currentTrack().dataset['phase']).toBe('pending');
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();
    request.flush(response('slow-result'));
    await settleGsap();

    expect(fixture.nativeElement.querySelector('.url').textContent).toContain('/slow-result');
  });

  it('restores readable fragments in source order before exposing backend failure feedback', async () => {
    reducedMotion = false;
    const destination = 'https://example.com/restore/these/pieces?in=order';
    submitAtFormBoundary(destination);
    http
      .expectOne('/api/v1/links')
      .flush({ code: 'INVALID_DESTINATION' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(currentTrack().dataset['phase']).toBe('pending');
    await settleGsap();

    const pieces = [...fixture.nativeElement.querySelectorAll('.url-piece')].map(
      (piece: Element) => piece.textContent?.trim() ?? '',
    );
    expect(pieces.join('')).toBe(destination);
    expect(currentTrack().dataset['phase']).toBe('error');
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('[role="alert"]'));
    expect(cutterAudio.play.mock.calls.map(([sound]) => sound)).not.toContain('final');
  });

  it('cleans a cancelled first run before animating a fresh retry', async () => {
    reducedMotion = false;
    submitAtFormBoundary(`https://example.com/${'original/'.repeat(10)}`);
    await waitForAnimationSetup();
    const request = http.expectOne('/api/v1/links');
    const carriage = fixture.nativeElement.querySelector('.scissor-carriage') as HTMLElement;
    const firstPieces = [...fixture.nativeElement.querySelectorAll('.url-piece')] as HTMLElement[];
    expect(travelTweensFor(carriage).length).toBeGreaterThan(0);

    setDestination('https://example.com/replacement');
    await settleGsap();

    expect(request.cancelled).toBe(true);
    expect(
      getComputedStyle(fixture.nativeElement.querySelector('.cutting-stage')).display,
    ).not.toBe('none');
    expect(currentTrack().dataset['phase']).toBe('idle');
    expect(getComputedStyle(currentTrack()).display).toBe('none');
    expect(fixture.nativeElement.querySelector('.result')).toBeNull();
    expect(nestedTweensFor(carriage)).toHaveLength(0);
    for (const element of [
      currentTrack(),
      fixture.nativeElement.querySelector('.paper-strip'),
      carriage,
      fixture.nativeElement.querySelector('.scissors'),
      fixture.nativeElement.querySelector('.scissor-upper-half'),
      fixture.nativeElement.querySelector('.scissor-lower-half'),
      fixture.nativeElement.querySelector('.cut-burst'),
      fixture.nativeElement.querySelector('.result-slot'),
      ...firstPieces,
    ] as HTMLElement[]) {
      expect(element.style.cssText).toBe('');
    }
    expect(
      fixture.nativeElement.querySelector('.scissor-upper-half').hasAttribute('data-svg-origin'),
    ).toBe(false);
    expect(
      fixture.nativeElement.querySelector('.scissor-lower-half').hasAttribute('data-svg-origin'),
    ).toBe(false);

    submitCurrentForm();
    expect(fixture.nativeElement.querySelectorAll('.url-piece')).toHaveLength(2);
    expect(getComputedStyle(fixture.nativeElement.querySelector('.paper-strip')).visibility).toBe(
      'visible',
    );
    http.expectOne('/api/v1/links').flush(response('replacement-success'));
    await settleGsap();
    expect(fixture.nativeElement.querySelector('.url').textContent).toContain(
      '/replacement-success',
    );
  });

  it('cancels the active request and GSAP context when the component is destroyed', async () => {
    reducedMotion = false;
    submitAtFormBoundary('https://example.com/destroyed');
    await waitForAnimationSetup();
    const request = http.expectOne('/api/v1/links');
    const carriage = fixture.nativeElement.querySelector('.scissor-carriage');
    expect(nestedTweensFor(carriage).length).toBeGreaterThan(0);

    fixture.destroy();

    expect(request.cancelled).toBe(true);
    expect(nestedTweensFor(carriage)).toHaveLength(0);
    expect(cutterAudio.close).toHaveBeenCalledOnce();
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

  async function settleGsap(): Promise<void> {
    await waitForAnimationSetup();
    for (let pass = 0; pass < 8; pass += 1) {
      for (const animation of gsap.globalTimeline.getChildren(false, true, true)) {
        if (animation.totalDuration() < 1000) animation.totalProgress(1);
      }
      await Promise.resolve();
      fixture.detectChanges();
    }
  }

  async function waitForAnimationSetup(): Promise<void> {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await flushMicrotasks(2);
    fixture.detectChanges();
  }

  async function advanceFiniteGsap(): Promise<void> {
    for (const animation of gsap.globalTimeline.getChildren(false, true, true)) {
      if (animation.totalDuration() < 1000) animation.totalProgress(1);
    }
    await flushMicrotasks(4);
    fixture.detectChanges();
  }

  async function flushMicrotasks(count: number): Promise<void> {
    for (let index = 0; index < count; index += 1) await Promise.resolve();
  }

  function nestedTweensFor(target: Element): gsap.core.Tween[] {
    return gsap.globalTimeline
      .getChildren(true, true, false)
      .filter((animation): animation is gsap.core.Tween => animation.targets().includes(target));
  }

  function travelTweensFor(carriage: Element): gsap.core.Tween[] {
    return nestedTweensFor(carriage).filter(
      (tween) => tween.duration() > 0 && typeof tween.vars['x'] === 'number',
    );
  }

  function assertPivotAndBounds(
    visits: gsap.core.Tween[],
    seams: number[],
    carriageWidth: number,
    surfaceWidth: number,
  ): void {
    expect(visits).toHaveLength(seams.length);
    visits.forEach((visit, index) => {
      const carriageX = visit.vars['x'] as number;
      expect(carriageX + carriageWidth * (61 / 110)).toBeCloseTo(seams[index], 5);
      expect(carriageX).toBeGreaterThanOrEqual(0);
      expect(carriageX + carriageWidth).toBeLessThanOrEqual(surfaceWidth);
    });
  }

  function assertTravelPrecedesDetach(visits: gsap.core.Tween[], pieces: HTMLElement[]): void {
    visits.forEach((visit, index) => {
      const detach = nestedTweensFor(pieces[index]).find((tween) => tween.vars['autoAlpha'] === 0);
      expect(detach).toBeDefined();
      expect(visit.endTime()).toBeLessThanOrEqual(detach?.startTime() ?? -1);
    });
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

  function positionedRect(left: number, top: number, width: number, height: number): DOMRect {
    return {
      ...rect(left, left + width, width, height),
      y: top,
      top,
      bottom: top + height,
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
    expect(getComputedStyle(fixture.nativeElement.querySelector('.paper-strip')).visibility).toBe(
      'hidden',
    );
    expect(getComputedStyle(fixture.nativeElement.querySelector('.offcut-fragment')).overflow).toBe(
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
    expect(result.closest('.result-slot')).not.toBeNull();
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
      getComputedStyle(fixture.nativeElement.querySelector('.offcut-fragment')).pointerEvents,
    ).toBe('none');
    expect(getComputedStyle(result).pointerEvents).toBe('auto');
    expect(fixture.nativeElement.textContent).not.toContain('Enlace listo');
    expect(fixture.nativeElement.querySelectorAll('.completion-status')).toHaveLength(1);
  });

  it('shows and submits the exact alias only for an active verified session', async () => {
    expect(fixture.nativeElement.querySelector('app-advanced-link-options')).toBeNull();
    activateRootOptions();
    const alias = fixture.nativeElement.querySelector(
      '#create-link-advanced-alias',
    ) as HTMLInputElement;
    alias.value = 'My-Story';
    alias.dispatchEvent(new Event('input', { bubbles: true }));

    submitAtFormBoundary('https://example.com/story');
    const request = http.expectOne('/api/v1/links');
    expect(request.request.body).toEqual({
      destination: 'https://example.com/story',
      alias: 'My-Story',
      expirationPolicy: 'THIRTY_DAYS',
    });
    request.flush({ ...response('Ab12cd34', `${location.origin}/r/My-Story`), alias: 'My-Story' });
    await settleCompletionFocus();
    expect(fixture.nativeElement.querySelector('.url').textContent).toContain('/r/My-Story');
  });

  it.each(['ab', '-invalid', 'invalid-', 'with space', 'a'.repeat(33)])(
    'blocks backend-invalid alias %s before the POST',
    (value) => {
      activateRootOptions();
      const alias = fixture.nativeElement.querySelector(
        '#create-link-advanced-alias',
      ) as HTMLInputElement;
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
    activateRootOptions();
    const alias = fixture.nativeElement.querySelector(
      '#create-link-advanced-alias',
    ) as HTMLInputElement;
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
      expirationPolicy: 'THIRTY_DAYS',
    });
  });

  it.each([
    ['ALIAS_INVALID_FORMAT', '3 y 32', 400],
    ['ALIAS_STRUCTURALLY_FORBIDDEN', 'no se puede usar', 422],
    ['ALIAS_RESERVED', 'no se puede usar', 422],
    ['ALIAS_CANONICAL_CONFLICT', 'no está disponible', 409],
  ])('keeps alias input-correction code %s inline', (code, message, status) => {
    activateRootOptions();
    const alias = fixture.nativeElement.querySelector(
      '#create-link-advanced-alias',
    ) as HTMLInputElement;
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

  it('hides advanced options and omits their request fields for anonymous visitors', () => {
    expect(fixture.nativeElement.querySelector('app-advanced-link-options')).toBeNull();
    expect(fixture.nativeElement.querySelector('.advanced-toggle')).toBeNull();

    submitAtFormBoundary('https://example.com/anonymous');

    expect(http.expectOne('/api/v1/links').request.body).toEqual({
      destination: 'https://example.com/anonymous',
    });
  });

  it('shows the shared options collapsed for an active session and submits its policy', () => {
    TestBed.inject(SessionStore).state.set('active');
    fixture.detectChanges();
    const options = fixture.nativeElement.querySelector('app-advanced-link-options');
    const toggle = options.querySelector('.advanced-toggle') as HTMLButtonElement;
    const region = options.querySelector('#create-link-advanced') as HTMLElement;

    expect(options).not.toBeNull();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe('create-link-advanced');
    expect(region.getAttribute('aria-hidden')).toBe('true');
    expect(region.hasAttribute('inert')).toBe(true);

    toggle.click();
    fixture.detectChanges();
    expect(options.querySelector('#create-link-advanced')).toBe(region);
    expect(region.hasAttribute('aria-hidden')).toBe(false);
    expect(region.hasAttribute('inert')).toBe(false);
    setAdvancedValue('#create-link-advanced-expiration', 'NINETY_DAYS');
    submitAtFormBoundary('https://example.com/owned');

    expect(http.expectOne('/api/v1/links').request.body).toEqual({
      destination: 'https://example.com/owned',
      expirationPolicy: 'NINETY_DAYS',
    });
  });

  it('clears expanded values when the session becomes anonymous and cannot leak them', () => {
    activateRootOptions();
    setAdvancedValue('#create-link-advanced-alias', 'private-alias');
    setAdvancedValue('#create-link-advanced-expiration', 'NEVER');

    TestBed.inject(SessionStore).markAnonymous('security');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-advanced-link-options')).toBeNull();
    submitAtFormBoundary('https://example.com/after-session-loss');
    expect(http.expectOne('/api/v1/links').request.body).toEqual({
      destination: 'https://example.com/after-session-loss',
    });

    TestBed.inject(SessionStore).state.set('active');
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.advanced-toggle') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(
      (fixture.nativeElement.querySelector('#create-link-advanced-alias') as HTMLInputElement)
        .value,
    ).toBe('');
    expect(
      (fixture.nativeElement.querySelector('#create-link-advanced-expiration') as HTMLSelectElement)
        .value,
    ).toBe('THIRTY_DAYS');
  });

  function activateRootOptions(): void {
    TestBed.inject(SessionStore).state.set('active');
    fixture.detectChanges();
    const toggle = fixture.nativeElement.querySelector('.advanced-toggle') as HTMLButtonElement;
    if (toggle.getAttribute('aria-expanded') === 'false') {
      toggle.click();
      fixture.detectChanges();
    }
  }

  function setAdvancedValue(selector: string, value: string): void {
    const control = fixture.nativeElement.querySelector(selector) as
      HTMLInputElement | HTMLSelectElement;
    control.value = value;
    control.dispatchEvent(
      new Event(control instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }),
    );
    fixture.detectChanges();
  }

  function notificationMessages(): string[] {
    return TestBed.inject(NotificationStore)
      .notifications()
      .map((notification) => notification.message);
  }
});
