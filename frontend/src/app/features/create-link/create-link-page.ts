import { CommonModule } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  InjectionToken,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Subscription, merge } from 'rxjs';
import { encode } from 'uqr';

import {
  COLLISION_EXHAUSTED_MESSAGE,
  ALIAS_CONFLICT_MESSAGE,
  ALIAS_FORBIDDEN_MESSAGE,
  ALIAS_INVALID_MESSAGE,
  ALIAS_SIGN_IN_MESSAGE,
  CreateLinkApi,
  GENERIC_CREATE_LINK_MESSAGE,
  INVALID_DESTINATION_MESSAGE,
  STORAGE_UNAVAILABLE_MESSAGE,
  safePublicUrl,
} from './create-link-api';
import { JourneyState } from './create-link.models';
import { SessionStore } from '../auth/session-store';
import { HomeSections } from './home-sections';
import { CuttingScissors } from './cutting-scissors';
import { NotificationStore } from '../../shared/notifications/notification-store';

export const QR_DOWNLOAD = new InjectionToken<(url: string) => Promise<void>>('QR_DOWNLOAD', {
  factory: () => downloadQrPng,
});

@Component({
  selector: 'app-create-link-page',
  imports: [CommonModule, ReactiveFormsModule, HomeSections, CuttingScissors],
  providers: [CreateLinkApi],
  templateUrl: './create-link-page.html',
  styleUrl: './create-link-page.scss',
})
export class CreateLinkPage {
  protected readonly destination = new FormControl('', { nonNullable: true });
  protected readonly alias = new FormControl('', { nonNullable: true });
  protected readonly state = signal<JourneyState>({ phase: 'idle' });
  protected readonly animationCycle = signal(0);
  protected readonly resultReady = signal(false);
  protected readonly session = inject(SessionStore);
  private readonly api = inject(CreateLinkApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly downloadQr = inject(QR_DOWNLOAD);
  private readonly notifications = inject(NotificationStore);
  private attempt = 0;
  private activeRequest?: Subscription;

  @ViewChild('result') private result?: ElementRef<HTMLElement>;
  @ViewChild('error') private error?: ElementRef<HTMLElement>;
  @ViewChild(CuttingScissors) private cutter?: CuttingScissors;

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

    const attempt = ++this.attempt;
    this.animationCycle.set(attempt);
    this.resultReady.set(false);
    this.state.set({ phase: 'pending' });
    const alias =
      this.session.state() === 'active' && this.alias.value !== '' ? this.alias.value : undefined;
    this.cutter?.begin(snapshotMaterial(value));
    this.activeRequest = this.api.create(value, alias).subscribe({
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
      error: (failure: { kind?: string }) => {
        if (attempt !== this.attempt) return;
        this.activeRequest = undefined;
        this.failCreation(failure.kind);
      },
    });
  }

  private revealResult(attempt: number, completed: boolean): void {
    if (!completed || attempt !== this.attempt || this.state().phase !== 'success') return;
    this.resultReady.set(true);
    this.changeDetector.detectChanges();
    this.result?.nativeElement.focus();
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

  protected async copy(): Promise<void> {
    const current = this.state();
    if (current.phase !== 'success') return;
    const attempt = this.attempt;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(current.url);
      else if (!fallbackCopy(current.url)) throw new Error('Clipboard unavailable');
      if (attempt === this.attempt && this.state().phase === 'success') {
        this.notifications.success('Enlace copiado.');
      }
    } catch {
      if (attempt === this.attempt && this.state().phase === 'success') {
        const copied = fallbackCopy(current.url);
        if (copied) this.notifications.success('Enlace copiado.');
        else
          this.notifications.error('No pudimos copiarlo. Selecciona la URL y cópiala manualmente.');
      }
    }
  }

  protected async downloadQrCode(): Promise<void> {
    const current = this.state();
    if (current.phase !== 'success' || current.qr === 'pending') return;
    const attempt = this.attempt;
    this.state.update((state) => (state.phase === 'success' ? { ...state, qr: 'pending' } : state));
    try {
      await this.downloadQr(current.url);
      if (attempt === this.attempt && this.state().phase === 'success') {
        this.state.update((state) =>
          state.phase === 'success' ? { ...state, qr: 'idle' } : state,
        );
        this.notifications.success('Código QR descargado.');
      }
    } catch {
      if (attempt === this.attempt && this.state().phase === 'success') {
        this.state.update((state) =>
          state.phase === 'success' ? { ...state, qr: 'idle' } : state,
        );
        this.notifications.error('No pudimos generar el código QR. Inténtalo de nuevo.');
      }
    }
  }

  private failCreation(kind?: string): void {
    const message = messageFor(kind);
    const delivery = isInputCorrection(kind) ? 'inline' : 'toast';
    this.state.set({ phase: 'error', message, delivery });
    this.cutter?.fail();
    if (delivery === 'inline') this.focusRegion('error');
    else this.notifications.error(message);
  }

  private focusRegion(region: 'result' | 'error'): void {
    this.changeDetector.detectChanges();
    const element = region === 'result' ? this.result?.nativeElement : this.error?.nativeElement;
    element?.focus();
  }
}

export async function downloadQrPng(url: string): Promise<void> {
  const { data, size } = encode(url, { border: 4, ecc: 'M' });
  const scale = Math.max(1, Math.floor(1024 / size));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size * scale;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#111111';
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) context.fillRect(x * scale, y * scale, scale, scale);
    }),
  );

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (value) => (value ? resolve(value) : reject(new Error('PNG generation failed'))),
      'image/png',
    ),
  );
  const objectUrl = URL.createObjectURL(blob);
  const download = document.createElement('a');
  download.href = objectUrl;
  download.download = 'curtu-qr.png';
  download.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}

function snapshotMaterial(value: string): string {
  return value.length <= 96 ? value : `${value.slice(0, 95)}…`;
}

function fallbackCopy(value: string): boolean {
  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.append(textarea);
  textarea.select();
  try {
    return typeof document.execCommand === 'function' && document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

function messageFor(kind?: string): string {
  switch (kind) {
    case 'invalid-destination':
      return INVALID_DESTINATION_MESSAGE;
    case 'collision-exhausted':
      return COLLISION_EXHAUSTED_MESSAGE;
    case 'storage-unavailable':
      return STORAGE_UNAVAILABLE_MESSAGE;
    case 'alias-authentication-required':
    case 'alias-verified-owner-required':
      return ALIAS_SIGN_IN_MESSAGE;
    case 'alias-invalid-format':
      return ALIAS_INVALID_MESSAGE;
    case 'alias-structurally-forbidden':
    case 'alias-reserved':
      return ALIAS_FORBIDDEN_MESSAGE;
    case 'alias-conflict':
      return ALIAS_CONFLICT_MESSAGE;
    case 'alias-persistence-unavailable':
      return STORAGE_UNAVAILABLE_MESSAGE;
    case 'alias-persistence-failure':
      return GENERIC_CREATE_LINK_MESSAGE;
    default:
      return GENERIC_CREATE_LINK_MESSAGE;
  }
}

function isInputCorrection(kind?: string): boolean {
  return [
    'invalid-destination',
    'alias-authentication-required',
    'alias-verified-owner-required',
    'alias-invalid-format',
    'alias-structurally-forbidden',
    'alias-reserved',
    'alias-conflict',
  ].includes(kind ?? '');
}
