import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  InjectionToken,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';

import { CUTTER_AUDIO_FACTORY, CutterAudio } from './cutting-scissors-audio';

export type GsapEngine = (typeof import('gsap'))['gsap'];

let gsapLoad: Promise<GsapEngine> | undefined;

export const CUTTER_GSAP_LOADER = new InjectionToken<() => Promise<GsapEngine>>(
  'CUTTER_GSAP_LOADER',
  {
    factory: () => () => (gsapLoad ??= import('gsap').then(({ gsap }) => gsap)),
  },
);

export const CUTTER_REDUCED_MOTION = new InjectionToken<() => boolean>('CUTTER_REDUCED_MOTION', {
  factory: () => () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
});

export function snapshotMaterial(value: string): string {
  return value.length <= 96 ? value : `${value.slice(0, 95)}…`;
}

export function splitMaterial(value: string): string[] {
  const material = snapshotMaterial(value);
  const schemeLength = material.match(/^[a-z][a-z\d+.-]*:\/\//i)?.[0].length ?? 0;
  const delimiter = material.slice(schemeLength).search(/[/?#]/);
  const authorityEnd = delimiter === -1 ? material.length : schemeLength + delimiter;
  const retained = material.slice(0, authorityEnd);
  const offcut = material.slice(authorityEnd);
  const cutCount = material.length > 72 ? 3 : material.length > 40 ? 2 : 1;

  if (!offcut) return splitEvenly(material, cutCount + 1);
  return [retained, ...splitEvenly(offcut, Math.min(cutCount, offcut.length))];
}

function splitEvenly(value: string, count: number): string[] {
  const pieces: string[] = [];
  let cursor = 0;
  for (let index = 0; index < count; index += 1) {
    const remaining = value.length - cursor;
    const take = Math.ceil(remaining / (count - index));
    pieces.push(value.slice(cursor, cursor + take));
    cursor += take;
  }
  return pieces.filter(Boolean);
}

interface CutTarget {
  piece: HTMLElement;
  seamX: number;
  carriageX: number;
}

const CARRIAGE_PIVOT_X_RATIO = 61 / 110;
export const SCISSOR_PIVOT = { x: 86, y: 61 } as const;
export const SCISSOR_CLOSE_ANGLE = 14;
const SCISSOR_SVG_ORIGIN = `${SCISSOR_PIVOT.x} ${SCISSOR_PIVOT.y}`;

@Component({
  selector: 'app-cutting-scissors',
  host: { '[class.is-idle]': "phase() === 'idle'" },
  template: `
    <button
      class="cut-sound-toggle"
      type="button"
      [attr.aria-label]="muted() ? 'Sonido de corte desactivado' : 'Sonido de corte activado'"
      [attr.aria-pressed]="!muted()"
      [attr.title]="muted() ? 'Activar sonido de corte' : 'Silenciar sonido de corte'"
      (click)="toggleMuted()"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M4 10v4h4l5 4V6L8 10H4Z" />
        <path class="sound-wave" [class.is-hidden]="muted()" d="M16 9c1.8 1.7 1.8 4.3 0 6" />
        <path class="sound-slash" [class.is-hidden]="!muted()" d="m16 9 5 6m0-6-5 6" />
      </svg>
    </button>
    <div
      #surface
      class="cut-track"
      [class.is-stable]="stable()"
      [attr.data-phase]="phase()"
      [attr.data-motion-cycle]="cycle"
    >
      <div #strip class="paper-strip">
        @for (fragment of fragments(); track $index) {
          <div
            #piece
            class="url-piece"
            [class.retained-fragment]="$first"
            [class.offcut-fragment]="!$first"
            [style.flex-grow]="fragment.length"
          >
            <span class="material-copy">{{ fragment }}</span>
          </div>
        }
      </div>
      <div #carriage class="scissor-carriage" aria-hidden="true">
        <svg #scissors class="scissors" viewBox="0 0 180 110" focusable="false">
          <g #upperHalf class="scissor-half scissor-upper-half">
            <path class="blade" d="M82 52 168 17c6-2 10 7 4 11L91 65z" />
            <path class="handle" d="M83 64C66 82 48 101 25 92 3 83 11 54 33 55c14 1 25 7 36 17" />
          </g>
          <g #lowerHalf class="scissor-half scissor-lower-half">
            <path class="blade" d="M82 59 169 89c6 2 4 12-3 11L88 70z" />
            <path class="handle" d="M82 58C68 35 43 18 21 26 0 34 7 65 29 66c15 1 28-6 38-14" />
          </g>
          <circle class="pivot" cx="86" cy="61" r="8" />
        </svg>
      </div>
      <span #burst class="cut-burst" aria-hidden="true">{{ finalCut() ? 'clack' : 'click' }}</span>
      <div #resultSlot class="result-slot">
        <ng-content />
      </div>
    </div>
  `,
  styleUrl: './cutting-scissors.scss',
})
export class CuttingScissors implements OnDestroy {
  protected readonly phase = signal<'idle' | 'pending' | 'success' | 'error'>('idle');
  protected readonly fragments = signal<string[]>([]);
  protected readonly finalCut = signal(false);
  protected readonly stable = signal(false);
  protected readonly muted = signal(false);
  protected cycle = 0;

  @ViewChild('surface', { static: true }) private surface!: ElementRef<HTMLElement>;
  @ViewChild('strip', { static: true }) private strip!: ElementRef<HTMLElement>;
  @ViewChild('carriage', { static: true }) private carriage!: ElementRef<HTMLElement>;
  @ViewChild('scissors', { static: true }) private scissors!: ElementRef<SVGElement>;
  @ViewChild('upperHalf', { static: true }) private upperHalf!: ElementRef<SVGGElement>;
  @ViewChild('lowerHalf', { static: true }) private lowerHalf!: ElementRef<SVGGElement>;
  @ViewChild('burst', { static: true }) private burst!: ElementRef<HTMLElement>;
  @ViewChild('resultSlot', { static: true }) private resultSlot!: ElementRef<HTMLElement>;

  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly reducedMotion = inject(CUTTER_REDUCED_MOTION);
  private readonly loadGsap = inject(CUTTER_GSAP_LOADER);
  private readonly audio: CutterAudio = inject(CUTTER_AUDIO_FACTORY)();
  private gsap?: GsapEngine;
  private engineLoad?: Promise<GsapEngine | null>;
  private context?: ReturnType<GsapEngine['context']>;
  private activeTimeline?: ReturnType<GsapEngine['timeline']>;
  private setupFinished: Promise<void> | null = null;
  private preliminaryFinished: Promise<void> | null = null;
  private cutTargets: CutTarget[] = [];
  private carriageStartX = 0;

  warmUp(): void {
    if (!this.reducedMotion()) void this.ensureGsap();
  }

  begin(material: string): void {
    this.cancel();
    const cycle = ++this.cycle;
    this.fragments.set(splitMaterial(material));
    this.phase.set('pending');
    this.changeDetector.detectChanges();
    this.useAudio((audio) => audio.prepare());
    if (this.reducedMotion()) return;

    this.setupFinished = this.ensureGsap().then(async (engine) => {
      if (!engine || cycle !== this.cycle) return;
      await this.waitForLayout();
      this.setupAnimation(cycle, engine);
    });
  }

  private setupAnimation(cycle: number, engine: GsapEngine): void {
    if (cycle !== this.cycle) return;

    const surface = this.surface.nativeElement;
    const carriage = this.carriage.nativeElement;
    const scissors = this.scissors.nativeElement;
    const burst = this.burst.nativeElement;
    const pieces = this.pieces();
    const surfaceRect = surface.getBoundingClientRect();
    const carriageRect = carriage.getBoundingClientRect();
    const pivotX = carriageRect.width * CARRIAGE_PIVOT_X_RATIO;
    this.carriageStartX = surfaceRect.width - carriageRect.width;
    this.cutTargets = pieces
      .slice(1)
      .map((piece) => {
        const seamX = piece.getBoundingClientRect().left - surfaceRect.left;
        return { piece, seamX, carriageX: seamX - pivotX };
      })
      .reverse();
    const preliminaryCuts = this.cutTargets.slice(0, -1);
    this.context = engine.context(() => {
      engine.set(carriage, {
        autoAlpha: 0,
        x: this.cutTargets[0]?.carriageX ?? this.carriageStartX,
      });
      engine.set(burst, { autoAlpha: 0, scale: 0.35, rotation: -12 });
      engine.set(scissors, { clearProps: 'all' });
      this.resetScissorHalves();
    }, surface);

    if (!preliminaryCuts.length) {
      this.preliminaryFinished = Promise.resolve();
      this.startWaiting(cycle);
      return;
    }
    const timeline = this.timeline();
    for (const [index, target] of preliminaryCuts.entries()) {
      this.addCut(timeline, target, index, false, cycle);
    }
    this.activeTimeline = timeline;
    this.preliminaryFinished = this.waitFor(timeline).then(() => {
      if (cycle !== this.cycle) return;
      this.activeTimeline = undefined;
      this.startWaiting(cycle);
    });
  }

  complete(): boolean | Promise<boolean> {
    if (this.reducedMotion()) {
      this.revertAnimationCycle();
      this.prepareResultLayout(false);
      this.stabilizeResultLayout();
      return true;
    }

    return this.finish(this.cycle);
  }

  fail(): boolean | Promise<boolean> {
    if (this.phase() === 'idle') return true;
    this.useAudio((audio) => audio.silence());
    if (this.reducedMotion()) {
      this.revertAnimationCycle();
      this.phase.set('error');
      return true;
    }

    return this.restore(this.cycle);
  }

  private async restore(cycle: number): Promise<boolean> {
    await this.setupFinished;
    if (cycle !== this.cycle) return false;
    if (!this.gsap) {
      this.phase.set('error');
      return true;
    }
    ++this.cycle;

    this.stopActiveTimeline();
    const pieces = this.pieces().slice(1);
    this.resetScissorHalves();
    const timeline = this.timeline();
    timeline.to(pieces, {
      x: 0,
      y: 0,
      rotation: 0,
      autoAlpha: 1,
      duration: 0.32,
      stagger: 0.07,
      ease: 'back.out(1.35)',
    });
    timeline.to(
      this.carriage.nativeElement,
      {
        x: this.carriageStartX,
        autoAlpha: 0,
        duration: 0.22,
        ease: 'power2.in',
      },
      '<',
    );
    this.activeTimeline = timeline;
    await this.waitFor(timeline);
    if (cycle + 1 !== this.cycle) return false;
    this.phase.set('error');
    this.activeTimeline = undefined;
    return true;
  }

  cancel(): void {
    this.useAudio((audio) => audio.silence());
    this.revertAnimationCycle();
    if (this.gsap) {
      const surface = this.surface.nativeElement;
      this.gsap.set(
        [
          surface,
          this.strip.nativeElement,
          this.carriage.nativeElement,
          this.scissors.nativeElement,
          this.burst.nativeElement,
          this.resultSlot.nativeElement,
          surface.querySelector('.result'),
          ...this.pieces(),
        ].filter(Boolean),
        { clearProps: 'all' },
      );
    }
    this.resetScissorHalves();
    this.cutTargets = [];
    this.carriageStartX = 0;
    this.fragments.set([]);
    this.finalCut.set(false);
    this.stable.set(false);
    this.phase.set('idle');
  }

  ngOnDestroy(): void {
    this.cancel();
    this.useAudio((audio) => audio.close());
  }

  private async finish(cycle: number): Promise<boolean> {
    await this.setupFinished;
    if (cycle !== this.cycle) return false;
    if (!this.gsap) {
      this.prepareResultLayout(false);
      this.stabilizeResultLayout();
      return true;
    }
    await this.preliminaryFinished;
    if (cycle !== this.cycle) return false;
    this.stopActiveTimeline();
    this.resetScissorHalves();
    const finalTarget = this.cutTargets.at(-1);
    const timeline = this.timeline();
    if (finalTarget) this.addCut(timeline, finalTarget, this.cutTargets.length - 1, true, cycle);
    this.activeTimeline = timeline;
    await this.waitFor(timeline);
    if (cycle !== this.cycle) return false;

    const { startHeight, targetHeight, result } = this.prepareResultLayout(true);
    const reveal = this.timeline();
    reveal.fromTo(
      this.surface.nativeElement,
      { height: startHeight },
      { height: targetHeight, duration: 0.28, ease: 'power2.inOut' },
      0,
    );
    reveal.to(this.strip.nativeElement, { autoAlpha: 0, duration: 0.16 }, 0);
    reveal.to(this.carriage.nativeElement, { autoAlpha: 0, duration: 0.16 }, 0);
    if (result) {
      reveal.fromTo(
        result,
        { clipPath: 'inset(0 0 100%)', autoAlpha: 0, y: -6 },
        { clipPath: 'inset(0)', autoAlpha: 1, y: 0, duration: 0.28, ease: 'power3.out' },
        0.08,
      );
    }
    this.activeTimeline = reveal;
    await this.waitFor(reveal);
    if (cycle !== this.cycle) return false;
    this.stabilizeResultLayout();
    this.activeTimeline = undefined;
    return true;
  }

  private addCut(
    timeline: ReturnType<GsapEngine['timeline']>,
    target: CutTarget,
    index: number,
    isFinal: boolean,
    cycle: number,
  ): void {
    timeline.to(this.carriage.nativeElement, {
      x: target.carriageX,
      autoAlpha: 1,
      duration: 0.24,
      ease: 'power3.inOut',
    });
    timeline.to([this.upperHalf.nativeElement, this.lowerHalf.nativeElement], {
      rotation: (halfIndex) => (halfIndex === 0 ? SCISSOR_CLOSE_ANGLE : -SCISSOR_CLOSE_ANGLE),
      duration: 0.08,
      yoyo: true,
      repeat: 1,
      svgOrigin: SCISSOR_SVG_ORIGIN,
      onRepeat: () => this.soundCut(cycle, isFinal),
    });
    timeline.set(this.burst.nativeElement, {
      left: Math.min(target.seamX - 34, Math.max(0, this.surface.nativeElement.clientWidth - 76)),
      top: 0,
      autoAlpha: 0,
      scale: 0.35,
      rotation: -12,
    });
    timeline.to(this.burst.nativeElement, {
      autoAlpha: 1,
      scale: 1,
      rotation: isFinal ? 7 : -3,
      duration: 0.08,
      ease: 'back.out(2)',
    });
    timeline.to(this.burst.nativeElement, { autoAlpha: 0, scale: 1.2, duration: 0.1 });
    timeline.to(target.piece, {
      x: 12 + index * 10,
      y: 56 + index * 10,
      rotation: index % 2 ? 9 : -8,
      autoAlpha: 0,
      duration: 0.28,
      ease: 'power2.in',
    });
  }

  protected toggleMuted(): void {
    const muted = !this.muted();
    this.muted.set(muted);
    if (muted) this.useAudio((audio) => audio.silence());
    else this.useAudio((audio) => audio.prepare());
  }

  private soundCut(cycle: number, isFinal: boolean): void {
    if (cycle !== this.cycle) return;
    this.finalCut.set(isFinal);
    if (!this.muted()) this.useAudio((audio) => audio.play(isFinal ? 'final' : 'light'));
  }

  private useAudio(action: (audio: CutterAudio) => void): void {
    try {
      action(this.audio);
    } catch {
      // Audio must never affect the link-creation flow.
    }
  }

  private startWaiting(cycle: number): void {
    if (cycle !== this.cycle) return;
    const timeline = this.timeline();
    timeline.to(this.carriage.nativeElement, {
      opacity: 0.82,
      duration: 0.16,
      yoyo: true,
      repeat: -1,
      ease: 'sine.inOut',
    });
    this.activeTimeline = timeline;
  }

  private prepareResultLayout(animate: boolean): {
    startHeight: number;
    targetHeight: number;
    result: HTMLElement | null;
  } {
    const surface = this.surface.nativeElement;
    const startHeight = surface.getBoundingClientRect().height;
    if (animate) this.gsap?.set(surface, { height: startHeight });
    this.phase.set('success');
    this.changeDetector.detectChanges();
    const result = surface.querySelector<HTMLElement>('.result');
    const surfaceStyle = getComputedStyle(surface);
    const resultStyle = result ? getComputedStyle(result) : null;
    const targetHeight = result
      ? result.getBoundingClientRect().height +
        this.pixels(resultStyle?.marginTop) +
        this.pixels(resultStyle?.marginBottom) +
        this.pixels(surfaceStyle.paddingTop) +
        this.pixels(surfaceStyle.paddingBottom) +
        this.pixels(surfaceStyle.borderTopWidth) +
        this.pixels(surfaceStyle.borderBottomWidth)
      : startHeight;
    return { startHeight, targetHeight, result };
  }

  private stabilizeResultLayout(): void {
    this.stable.set(true);
    this.changeDetector.detectChanges();
    this.surface.nativeElement.style.removeProperty('height');
  }

  private pixels(value?: string): number {
    const parsed = Number.parseFloat(value ?? '0');
    return Number.isFinite(parsed) ? parsed : 0;
  }

  private pieces(): HTMLElement[] {
    return Array.from(this.surface.nativeElement.querySelectorAll<HTMLElement>('.url-piece'));
  }

  private resetScissorHalves(): void {
    const halves = [this.upperHalf.nativeElement, this.lowerHalf.nativeElement];
    this.gsap?.set(halves, { clearProps: 'all' });
    for (const half of halves) {
      half.style.removeProperty('transform-origin');
      half.removeAttribute('data-svg-origin');
    }
  }

  private timeline(): ReturnType<GsapEngine['timeline']> {
    const engine = this.gsap;
    if (!engine) throw new Error('GSAP is unavailable');
    return this.context?.add(() => engine.timeline()) ?? engine.timeline();
  }

  private stopActiveTimeline(): void {
    this.activeTimeline?.kill();
    this.activeTimeline = undefined;
  }

  private revertAnimationCycle(): void {
    ++this.cycle;
    this.stopActiveTimeline();
    this.context?.revert();
    this.context = undefined;
    this.setupFinished = null;
    this.preliminaryFinished = null;
  }

  private waitFor(timeline: ReturnType<GsapEngine['timeline']>): Promise<void> {
    return new Promise((resolve) => {
      timeline.eventCallback('onComplete', resolve);
      timeline.eventCallback('onInterrupt', resolve);
    });
  }

  private ensureGsap(): Promise<GsapEngine | null> {
    return (this.engineLoad ??= this.loadGsap().then(
      (engine) => (this.gsap = engine),
      () => null,
    ));
  }

  private waitForLayout(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }
}
