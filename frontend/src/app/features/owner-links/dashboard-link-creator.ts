import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
  effect,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription, merge } from 'rxjs';

import {
  CreateLinkApi,
  createLinkMessageFor,
  isCreateLinkInputCorrection,
  safePublicUrl,
} from '../create-link/create-link-api';
import { CreateLinkRateLimitState } from '../create-link/create-link-rate-limit-state';
import { SessionStore } from '../auth/session-store';
import { NotificationStore } from '../../shared/notifications/notification-store';
import { CreatedLinkResult } from '../create-link/created-link-result';
import { CuttingScissors, snapshotMaterial } from '../create-link/cutting-scissors';
import { ALIAS_VALIDATORS, suggestAliases } from '../create-link/alias-options';
import { ExpirationPolicy } from '../create-link/create-link.models';
import { AdvancedLinkOptions } from '../create-link/advanced-link-options';

type CreatorState =
  | { phase: 'idle' | 'pending' }
  | { phase: 'success'; url: string; qr: 'idle' | 'pending' }
  | { phase: 'error'; message: string };

@Component({
  selector: 'app-dashboard-link-creator',
  imports: [ReactiveFormsModule, CreatedLinkResult, CuttingScissors, AdvancedLinkOptions],
  providers: [CreateLinkApi],
  templateUrl: './dashboard-link-creator.html',
  styleUrl: './dashboard-link-creator.scss',
})
export class DashboardLinkCreator {
  readonly created = output<void>();
  protected readonly destination = new FormControl('', { nonNullable: true });
  protected readonly alias = new FormControl('', {
    nonNullable: true,
    validators: ALIAS_VALIDATORS,
  });
  protected readonly expirationPolicy = new FormControl<ExpirationPolicy>('THIRTY_DAYS', {
    nonNullable: true,
  });
  protected readonly aliasSuggestions = signal<string[]>([]);
  protected readonly state = signal<CreatorState>({ phase: 'idle' });
  protected readonly animationCycle = signal(0);
  protected readonly resultReady = signal(false);
  protected readonly rateLimit = inject(CreateLinkRateLimitState);
  private readonly api = inject(CreateLinkApi);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = inject(NotificationStore);
  private readonly router = inject(Router);
  protected readonly session = inject(SessionStore);
  @ViewChild('feedback') private feedback?: ElementRef<HTMLElement>;
  @ViewChild(CuttingScissors) private cutter?: CuttingScissors;
  @ViewChild(CreatedLinkResult) private result?: CreatedLinkResult;
  private attempt = 0;
  private activeRequest?: Subscription;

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
    if (
      this.session.state() !== 'active' ||
      this.state().phase === 'pending' ||
      this.rateLimit.blocked()
    )
      return;
    const destination = this.destination.value.trim();
    if (!destination) return this.fail('Introduce una URL de destino.');
    if (this.alias.invalid) {
      this.alias.markAsTouched();
      return this.fail(createLinkMessageFor('alias-invalid-format'));
    }

    this.aliasSuggestions.set([]);
    const attempt = ++this.attempt;
    this.animationCycle.set(attempt);
    this.resultReady.set(false);
    this.state.set({ phase: 'pending' });
    const alias = this.alias.value === '' ? undefined : this.alias.value;
    this.cutter?.begin(snapshotMaterial(destination));
    this.activeRequest = this.api
      .create(destination, alias, this.expirationPolicy.value)
      .subscribe({
        next: (response) => {
          if (attempt !== this.attempt) return;
          this.activeRequest = undefined;
          const url = safePublicUrl(response.publicUrl);
          if (!url) return this.fail(createLinkMessageFor('generic'));
          this.state.set({ phase: 'success', url, qr: 'idle' });
          this.notifications.success('Enlace creado.');
          this.created.emit();
          const completion = this.cutter?.complete() ?? true;
          if (typeof completion === 'boolean') this.revealResult(attempt, completion);
          else void completion.then((completed) => this.revealResult(attempt, completed));
        },
        error: (failure: { kind?: string; status?: number; retryAfterSeconds?: number }) => {
          if (attempt !== this.attempt) return;
          this.activeRequest = undefined;
          if (failure.status === 401) {
            this.cutter?.cancel();
            this.session.markAnonymous('security');
            void this.router.navigateByUrl('/app/login', { replaceUrl: true });
            return;
          }
          const message = createLinkMessageFor(failure.kind);
          if (failure.kind === 'rate-limited') {
            this.rateLimit.block(failure.retryAfterSeconds);
            this.fail(createLinkMessageFor(failure.kind));
          } else if (isCreateLinkInputCorrection(failure.kind)) {
            this.aliasSuggestions.set(
              failure.kind === 'alias-conflict' ? suggestAliases(this.alias.value) : [],
            );
            this.fail(message);
          } else {
            this.fail(message, true);
          }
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

  private fail(message: string, notify = false): void {
    const attempt = this.attempt;
    const restoration = this.cutter?.fail() ?? true;
    const presentError = (restored: boolean): void => {
      if (!restored || attempt !== this.attempt) return;
      this.state.set({ phase: 'error', message });
      if (notify) this.notifications.error(message);
      this.focusFeedback();
    };
    if (typeof restoration === 'boolean') presentError(restoration);
    else void restoration.then(presentError);
  }

  private focusFeedback(): void {
    this.changeDetector.detectChanges();
    this.feedback?.nativeElement.focus();
  }
}
