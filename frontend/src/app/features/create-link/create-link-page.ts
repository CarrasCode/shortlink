import { CommonModule } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Subscription, merge } from 'rxjs';
import {
  CreateLinkApi,
  createLinkMessageFor,
  isCreateLinkInputCorrection,
  safePublicUrl,
} from './create-link-api';
import { CreateLinkRateLimitState } from './create-link-rate-limit-state';
import { downloadQrPng } from './create-link-actions';
import { ExpirationPolicy, JourneyState } from './create-link.models';
import { SessionStore } from '../auth/session-store';
import { HomeSections } from './home-sections';
import { CuttingScissors, snapshotMaterial } from './cutting-scissors';
import { NotificationStore } from '../../shared/notifications/notification-store';
import { CreatedLinkResult, QR_DOWNLOAD } from './created-link-result';
import { ALIAS_VALIDATORS, suggestAliases } from './alias-options';
import { AdvancedLinkOptions } from './advanced-link-options';

@Component({
  selector: 'app-create-link-page',
  imports: [
    CommonModule,
    ReactiveFormsModule,
    HomeSections,
    CuttingScissors,
    CreatedLinkResult,
    AdvancedLinkOptions,
  ],
  providers: [CreateLinkApi],
  templateUrl: './create-link-page.html',
  styleUrl: './create-link-page.scss',
})
export class CreateLinkPage {
  protected readonly destination = new FormControl('', { nonNullable: true });
  protected readonly alias = new FormControl('', {
    nonNullable: true,
    validators: ALIAS_VALIDATORS,
  });
  protected readonly expirationPolicy = new FormControl<ExpirationPolicy>('THIRTY_DAYS', {
    nonNullable: true,
  });
  protected readonly aliasSuggestions = signal<string[]>([]);
  protected readonly state = signal<JourneyState>({ phase: 'idle' });
  protected readonly animationCycle = signal(0);
  protected readonly resultReady = signal(false);
  protected readonly rateLimit = inject(CreateLinkRateLimitState);
  protected readonly session = inject(SessionStore);
  private readonly api = inject(CreateLinkApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly notifications = inject(NotificationStore);
  private attempt = 0;
  private activeRequest?: Subscription;

  @ViewChild(CreatedLinkResult) private result?: CreatedLinkResult;
  @ViewChild('error') private error?: ElementRef<HTMLElement>;
  @ViewChild(CuttingScissors) private cutter?: CuttingScissors;

  constructor() {
    this.alias.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (!this.aliasSuggestions().length) return;
      this.aliasSuggestions.set([]);
      if (this.state().phase === 'error') this.state.set({ phase: 'idle' });
    });
    merge(
      this.destination.valueChanges,
      this.alias.valueChanges,
      this.expirationPolicy.valueChanges,
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!['pending', 'success'].includes(this.state().phase)) return;
        this.resetJourney();
      });
    let hadActiveSession = this.session.state() === 'active';
    effect(() => {
      const active = this.session.state() === 'active';
      if (hadActiveSession && !active) {
        this.alias.reset('');
        this.expirationPolicy.reset('THIRTY_DAYS');
        this.aliasSuggestions.set([]);
        this.resetJourney();
      }
      hadActiveSession = active;
    });
    this.destroyRef.onDestroy(() => this.invalidateActiveRequest());
  }

  protected submit(): void {
    if (this.state().phase === 'pending' || this.rateLimit.blocked()) return;

    const value = this.destination.value.trim();
    if (!value) {
      this.state.set({
        phase: 'error',
        message: 'Introduce una URL de destino.',
        delivery: 'inline',
      });
      this.focusRegion('error');
      return;
    }

    const authenticated = this.session.state() === 'active';
    if (authenticated && this.alias.invalid) {
      this.alias.markAsTouched();
      this.failCreation('alias-invalid-format');
      return;
    }

    this.aliasSuggestions.set([]);
    const attempt = ++this.attempt;
    this.animationCycle.set(attempt);
    this.resultReady.set(false);
    this.state.set({ phase: 'pending' });
    const alias = authenticated && this.alias.value !== '' ? this.alias.value : undefined;
    const expirationPolicy = authenticated ? this.expirationPolicy.value : undefined;
    this.cutter?.begin(snapshotMaterial(value));
    this.activeRequest = this.api.create(value, alias, expirationPolicy).subscribe({
      next: (response) => {
        if (attempt !== this.attempt) return;
        this.activeRequest = undefined;
        const url = safePublicUrl(response.publicUrl);
        if (!url) {
          this.failCreation('generic');
          return;
        }
        this.state.set({ phase: 'success', url, qr: 'idle' });
        const completion = this.cutter?.complete() ?? true;
        if (typeof completion === 'boolean') this.revealResult(attempt, completion);
        else void completion.then((completed) => this.revealResult(attempt, completed));
      },
      error: (failure: { kind?: string; retryAfterSeconds?: number }) => {
        if (attempt !== this.attempt) return;
        this.activeRequest = undefined;
        this.failCreation(failure.kind, failure.retryAfterSeconds);
      },
    });
  }

  protected warmUpAnimation(): void {
    this.cutter?.warmUp();
  }

  private revealResult(attempt: number, completed: boolean): void {
    if (!completed || attempt !== this.attempt || this.state().phase !== 'success') return;
    this.resultReady.set(true);
    this.changeDetector.detectChanges();
    this.result?.focus();
  }

  private resetJourney(): void {
    this.invalidateActiveRequest();
    this.animationCycle.set(this.attempt);
    this.resultReady.set(false);
    this.state.set({ phase: 'idle' });
    this.cutter?.cancel();
  }

  private invalidateActiveRequest(): void {
    ++this.attempt;
    this.activeRequest?.unsubscribe();
    this.activeRequest = undefined;
  }

  private failCreation(kind?: string, retryAfterSeconds?: number): void {
    const message = createLinkMessageFor(kind);
    const delivery =
      isCreateLinkInputCorrection(kind) || kind === 'rate-limited' ? 'inline' : 'toast';
    const attempt = this.attempt;
    const restoration = this.cutter?.fail() ?? true;
    const presentError = (restored: boolean): void => {
      if (!restored || attempt !== this.attempt) return;
      this.state.set({ phase: 'error', message, delivery });
      if (kind === 'rate-limited') this.rateLimit.block(retryAfterSeconds);
      this.aliasSuggestions.set(kind === 'alias-conflict' ? suggestAliases(this.alias.value) : []);
      if (delivery === 'inline') this.focusRegion('error');
      else this.notifications.error(message);
    };
    if (typeof restoration === 'boolean') presentError(restoration);
    else void restoration.then(presentError);
  }

  private focusRegion(region: 'result' | 'error'): void {
    this.changeDetector.detectChanges();
    if (region === 'result') this.result?.focus();
    else this.error?.nativeElement.focus();
  }
}

export { downloadQrPng } from './create-link-actions';
export { QR_DOWNLOAD } from './created-link-result';
