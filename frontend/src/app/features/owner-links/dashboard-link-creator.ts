import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  ViewChild,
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
import { SessionStore } from '../auth/session-store';
import { NotificationStore } from '../../shared/notifications/notification-store';
import { CreatedLinkResult } from '../create-link/created-link-result';
import { CuttingScissors, snapshotMaterial } from '../create-link/cutting-scissors';

type CreatorState =
  | { phase: 'idle' | 'pending' }
  | { phase: 'success'; url: string; qr: 'idle' | 'pending' }
  | { phase: 'error'; message: string };

@Component({
  selector: 'app-dashboard-link-creator',
  imports: [ReactiveFormsModule, CreatedLinkResult, CuttingScissors],
  providers: [CreateLinkApi],
  templateUrl: './dashboard-link-creator.html',
  styleUrl: './dashboard-link-creator.scss',
})
export class DashboardLinkCreator {
  readonly created = output<void>();
  protected readonly destination = new FormControl('', { nonNullable: true });
  protected readonly alias = new FormControl('', { nonNullable: true });
  protected readonly state = signal<CreatorState>({ phase: 'idle' });
  protected readonly animationCycle = signal(0);
  protected readonly resultReady = signal(false);
  private readonly api = inject(CreateLinkApi);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = inject(NotificationStore);
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  @ViewChild('feedback') private feedback?: ElementRef<HTMLElement>;
  @ViewChild(CuttingScissors) private cutter?: CuttingScissors;
  @ViewChild(CreatedLinkResult) private result?: CreatedLinkResult;
  private attempt = 0;
  private activeRequest?: Subscription;

  constructor() {
    merge(this.destination.valueChanges, this.alias.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!['pending', 'success'].includes(this.state().phase)) return;
        this.resetJourney();
      });
    this.destroyRef.onDestroy(() => this.invalidateActiveRequest());
  }

  protected submit(): void {
    if (this.state().phase === 'pending') return;
    const destination = this.destination.value.trim();
    if (!destination) return this.fail('Introduce una URL de destino.');

    const attempt = ++this.attempt;
    this.animationCycle.set(attempt);
    this.resultReady.set(false);
    this.state.set({ phase: 'pending' });
    const alias = this.alias.value === '' ? undefined : this.alias.value;
    this.cutter?.begin(snapshotMaterial(destination));
    this.activeRequest = this.api.create(destination, alias).subscribe({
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
      error: (failure: { kind?: string; status?: number }) => {
        if (attempt !== this.attempt) return;
        this.activeRequest = undefined;
        if (failure.status === 401) {
          this.session.markAnonymous('security');
          void this.router.navigateByUrl('/app/login', { replaceUrl: true });
          return;
        }
        const message = createLinkMessageFor(failure.kind);
        if (isCreateLinkInputCorrection(failure.kind)) this.fail(message);
        else {
          this.state.set({ phase: 'error', message });
          this.notifications.error(message);
        }
      },
    });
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

  private fail(message: string): void {
    this.state.set({ phase: 'error', message });
    this.cutter?.fail();
    this.focusFeedback();
  }

  private focusFeedback(): void {
    this.changeDetector.detectChanges();
    this.feedback?.nativeElement.focus();
  }
}
