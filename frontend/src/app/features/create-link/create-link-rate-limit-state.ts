import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class CreateLinkRateLimitState {
  readonly blocked = signal(false);
  private expiry?: ReturnType<typeof setTimeout>;

  block(retryAfterSeconds?: number): void {
    this.clearTimer();
    if (!retryAfterSeconds || retryAfterSeconds <= 0 || retryAfterSeconds > 86_400) {
      this.blocked.set(false);
      return;
    }
    this.blocked.set(true);
    this.expiry = setTimeout(() => {
      this.expiry = undefined;
      this.blocked.set(false);
    }, retryAfterSeconds * 1000);
  }

  private clearTimer(): void {
    if (this.expiry !== undefined) clearTimeout(this.expiry);
    this.expiry = undefined;
  }
}
