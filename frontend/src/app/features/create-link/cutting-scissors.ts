import {
  Component,
  ElementRef,
  InjectionToken,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';

export type CutterAnimationRunner = (
  element: Element,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
) => Animation | null;

export const CUTTER_ANIMATION = new InjectionToken<CutterAnimationRunner>('CUTTER_ANIMATION', {
  factory: () => (element, keyframes, options) =>
    typeof element.animate === 'function' ? element.animate(keyframes, options) : null,
});

export const CUTTER_REDUCED_MOTION = new InjectionToken<() => boolean>('CUTTER_REDUCED_MOTION', {
  factory: () => () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
});

export function snapshotMaterial(value: string): string {
  return value.length <= 96 ? value : `${value.slice(0, 95)}…`;
}

@Component({
  selector: 'app-cutting-scissors',
  template: `
    <div
      #surface
      class="cut-track"
      [class.is-stable]="stable()"
      [attr.data-phase]="phase()"
      [attr.data-motion-cycle]="cycle"
    >
      <div #retained class="fragment retained-fragment">
        <span class="material-copy" aria-hidden="true">{{ material() }}</span>
        <ng-content />
      </div>
      <span #seam class="cut-seam" data-cut-edge="seam" aria-hidden="true"></span>
      <div class="offcut-clip" aria-hidden="true">
        <div #offcut class="fragment offcut-fragment">
          <span class="material-copy">{{ material() }}</span>
        </div>
      </div>
      <svg #scissors class="scissors" viewBox="0 0 62 46" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="8"></circle>
        <circle cx="12" cy="34" r="8"></circle>
        <path #topBlade d="M18 16 53 35"></path>
        <path #bottomBlade d="M18 30 53 11"></path>
        <circle cx="25" cy="23" r="3"></circle>
      </svg>
      <span #spark class="cut-spark" aria-hidden="true"></span>
    </div>
  `,
  styleUrl: './cutting-scissors.scss',
})
export class CuttingScissors implements OnDestroy {
  protected readonly phase = signal<'idle' | 'pending' | 'success' | 'error'>('idle');
  protected readonly material = signal('');
  protected readonly stable = signal(false);
  protected cycle = 0;

  @ViewChild('surface', { static: true }) private surface!: ElementRef<HTMLElement>;
  @ViewChild('retained', { static: true }) private retained!: ElementRef<HTMLElement>;
  @ViewChild('seam', { static: true }) private seam!: ElementRef<HTMLElement>;
  @ViewChild('offcut', { static: true }) private offcut!: ElementRef<HTMLElement>;
  @ViewChild('scissors', { static: true }) private scissors!: ElementRef<SVGElement>;
  @ViewChild('topBlade', { static: true }) private topBlade!: ElementRef<SVGPathElement>;
  @ViewChild('bottomBlade', { static: true }) private bottomBlade!: ElementRef<SVGPathElement>;
  @ViewChild('spark', { static: true }) private spark!: ElementRef<HTMLElement>;

  private readonly runAnimation = inject(CUTTER_ANIMATION);
  private readonly reducedMotion = inject(CUTTER_REDUCED_MOTION);
  private readonly animations = new Set<Animation>();
  private travelFinished: Promise<void> | null = null;

  begin(material: string): void {
    this.cancel();
    const cycle = ++this.cycle;
    this.material.set(material);
    this.phase.set('pending');
    void this.surface.nativeElement.offsetWidth;
    if (this.reducedMotion()) return;

    const surface = this.surface.nativeElement.getBoundingClientRect();
    const seam = this.seam.nativeElement.getBoundingClientRect();
    const scissors = this.scissors.nativeElement.getBoundingClientRect();
    const travel = Math.max(
      0,
      Math.min(
        seam.left - scissors.left - scissors.width * 0.54,
        surface.right - scissors.right - 4,
      ),
    );
    this.play(
      this.retained.nativeElement,
      [{ transform: 'scaleX(.985)' }, { transform: 'scaleX(1)' }],
      { duration: 140, easing: 'cubic-bezier(.2,.8,.2,1)' },
      cycle,
    );
    this.travelFinished = this.play(
      this.scissors.nativeElement,
      [
        { transform: 'translateX(0) rotate(-7deg)' },
        { transform: `translateX(${travel}px) rotate(-1deg)` },
      ],
      { delay: 140, duration: 480, easing: 'cubic-bezier(.55,.02,.22,1)', fill: 'forwards' },
      cycle,
    );
  }

  complete(): boolean | Promise<boolean> {
    const cycle = this.cycle;
    if (this.reducedMotion() || !this.travelFinished) {
      this.phase.set('success');
      this.stable.set(true);
      return true;
    }
    return this.finish(cycle);
  }

  fail(): void {
    const current = getComputedStyle(this.scissors.nativeElement).transform;
    const cycle = ++this.cycle;
    this.cancelAnimations();
    this.stable.set(false);
    this.phase.set('error');
    if (this.reducedMotion()) return;
    this.play(
      this.scissors.nativeElement,
      [
        { transform: current === 'none' ? 'translateX(0) rotate(-7deg)' : current },
        { transform: 'translateX(0) rotate(-7deg)' },
      ],
      { duration: 180, easing: 'ease-out', fill: 'forwards' },
      cycle,
    );
  }

  cancel(): void {
    ++this.cycle;
    this.cancelAnimations();
    this.travelFinished = null;
    this.material.set('');
    this.stable.set(false);
    this.phase.set('idle');
    this.resetVisualState();
  }

  ngOnDestroy(): void {
    this.cancel();
  }

  private async finish(cycle: number): Promise<boolean> {
    await this.travelFinished;
    if (cycle !== this.cycle) return false;
    await Promise.all([
      this.play(
        this.topBlade.nativeElement,
        [{ transform: 'rotate(0)' }, { transform: 'rotate(-17deg)' }],
        { duration: 150, easing: 'ease-in-out', fill: 'forwards' },
        cycle,
      ),
      this.play(
        this.bottomBlade.nativeElement,
        [{ transform: 'rotate(0)' }, { transform: 'rotate(17deg)' }],
        { duration: 150, easing: 'ease-in-out', fill: 'forwards' },
        cycle,
      ),
    ]);
    if (cycle !== this.cycle) return false;
    this.phase.set('success');
    const retained = this.retained.nativeElement;
    const result = this.surface.nativeElement.querySelector<HTMLElement>('.result');
    const startHeight = retained.getBoundingClientRect().height;
    const targetHeight = startHeight + (result?.scrollHeight ?? 0);
    const retainedAnimation = this.startAnimation(
      retained,
      [
        { clipPath: 'inset(0 28% 0 0)', height: `${startHeight}px`, transform: 'translateY(0)' },
        { clipPath: 'inset(0)', height: `${targetHeight}px`, transform: 'translateY(.08rem)' },
      ],
      { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' },
    );
    await Promise.all([
      this.play(
        this.offcut.nativeElement,
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translate(95%, .6rem) rotate(5deg)' },
        ],
        { duration: 240, easing: 'cubic-bezier(.3,.7,.25,1)', fill: 'forwards' },
        cycle,
      ),
      this.waitForAnimation(retainedAnimation),
      result
        ? this.play(
            result,
            [
              { clipPath: 'inset(0 0 100%)', opacity: 0, transform: 'translateY(-.35rem)' },
              { clipPath: 'inset(0)', opacity: 1, transform: 'translateY(0)' },
            ],
            { duration: 360, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' },
            cycle,
          )
        : null,
      this.play(
        this.spark.nativeElement,
        [
          { opacity: 0, transform: 'scale(.4)' },
          { opacity: 1, offset: 0.35, transform: 'scale(1)' },
          { opacity: 0, transform: 'scale(1.7)' },
        ],
        { duration: 180, easing: 'ease-out', fill: 'forwards' },
        cycle,
      ),
    ]);
    if (cycle !== this.cycle) return false;
    retained.style.height = `${targetHeight}px`;
    retained.style.clipPath = 'none';
    retained.style.transform = 'translateY(.08rem)';
    retainedAnimation?.cancel();
    if (retainedAnimation) this.animations.delete(retainedAnimation);
    this.stable.set(true);
    return true;
  }

  private play(
    element: Element,
    keyframes: Keyframe[],
    options: KeyframeAnimationOptions,
    cycle: number,
  ): Promise<void> | null {
    return this.waitForAnimation(this.startAnimation(element, keyframes, options));
  }

  private startAnimation(
    element: Element,
    keyframes: Keyframe[],
    options: KeyframeAnimationOptions,
  ): Animation | null {
    const animation = this.runAnimation(element, keyframes, options);
    if (!animation) return null;
    this.animations.add(animation);
    return animation;
  }

  private waitForAnimation(animation: Animation | null): Promise<void> | null {
    if (!animation) return null;
    return animation.finished.catch(() => undefined).then(() => undefined);
  }

  private cancelAnimations(): void {
    for (const animation of this.animations) animation.cancel();
    this.animations.clear();
  }

  private resetVisualState(): void {
    for (const element of [
      this.retained.nativeElement,
      this.offcut.nativeElement,
      this.scissors.nativeElement,
      this.topBlade.nativeElement,
      this.bottomBlade.nativeElement,
      this.spark.nativeElement,
    ]) {
      for (const property of ['clip-path', 'height', 'opacity', 'transform']) {
        (element as HTMLElement | SVGElement).style.removeProperty(property);
      }
    }
  }
}
