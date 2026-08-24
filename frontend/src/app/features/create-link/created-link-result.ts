import {
  Component,
  DestroyRef,
  ElementRef,
  InjectionToken,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

import { copyText, downloadQrPng } from './create-link-actions';
import { NotificationStore } from '../../shared/notifications/notification-store';

export const QR_DOWNLOAD = new InjectionToken<(url: string) => Promise<void>>('QR_DOWNLOAD', {
  factory: () => downloadQrPng,
});

@Component({
  selector: 'app-created-link-result',
  templateUrl: './created-link-result.html',
  styleUrl: './created-link-result.scss',
})
export class CreatedLinkResult {
  readonly url = input.required<string>();
  readonly ready = input(true);
  protected readonly qrPending = signal(false);
  private readonly result = viewChild.required<ElementRef<HTMLElement>>('result');
  private readonly downloadQr = inject(QR_DOWNLOAD);
  private readonly destroyRef = inject(DestroyRef);
  private readonly notifications = inject(NotificationStore);
  private generation = 0;
  private currentUrl?: string;

  constructor() {
    effect(() => {
      const url = this.url();
      if (this.currentUrl !== undefined && url !== this.currentUrl) {
        this.generation += 1;
        this.qrPending.set(false);
      }
      this.currentUrl = url;
    });
    this.destroyRef.onDestroy(() => (this.generation += 1));
  }

  focus(): void {
    this.result().nativeElement.focus();
  }

  protected async copy(): Promise<void> {
    const url = this.url();
    const generation = this.generation;
    if (await copyText(url)) {
      if (generation === this.generation && url === this.url())
        this.notifications.success('Enlace copiado.');
    } else if (generation === this.generation && url === this.url()) {
      this.notifications.error('No pudimos copiarlo. Selecciona la URL y cópiala manualmente.');
    }
  }

  protected async downloadQrCode(): Promise<void> {
    if (this.qrPending()) return;
    const url = this.url();
    const generation = this.generation;
    this.qrPending.set(true);
    try {
      await this.downloadQr(url);
      if (generation === this.generation && url === this.url()) {
        this.qrPending.set(false);
        this.notifications.success('Código QR descargado.');
      }
    } catch {
      if (generation === this.generation && url === this.url()) {
        this.qrPending.set(false);
        this.notifications.error('No pudimos generar el código QR. Inténtalo de nuevo.');
      }
    }
  }
}
