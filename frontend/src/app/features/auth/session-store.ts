import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AuthApi } from './auth-api';
import { isNewerTabEvent, type SessionState, type TabEvent } from './auth.models';

@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly api = inject(AuthApi);
  private readonly router = inject(Router);
  private readonly channel =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('shortlink-auth');
  private readonly sender = crypto.randomUUID();
  private readonly revision = signal(0);
  private bootstrapPromise?: Promise<void>;
  private lastEvent?: TabEvent;
  readonly state = signal<SessionState>('anonymous');
  readonly securityNotice = signal(false);
  readonly logoutState = signal<'idle' | 'pending' | 'confirmed' | 'degraded'>('idle');
  private logoutAttempts = 0;

  constructor() {
    this.channel?.addEventListener('message', (event: MessageEvent<TabEvent>) => {
      if (!this.lastEvent || isNewerTabEvent(event.data, this.lastEvent)) {
        this.lastEvent = event.data;
        this.revision.update((value) => Math.max(value, Number(event.data.revision)));
        this.state.set(event.data.state);
        this.logoutState.set(
          event.data.state === 'anonymous' && event.data.cause === 'logout' ? 'confirmed' : 'idle',
        );
        this.securityNotice.set(event.data.cause === 'security');
      }
    });
  }

  bootstrap(): Promise<void> {
    if (!this.bootstrapPromise) {
      this.bootstrapPromise = firstValueFrom(this.api.refresh()).then(
        () => this.state.set('active'),
        async (error: { kind?: string }) => {
          this.state.set('anonymous');
          this.securityNotice.set(error.kind === 'security');
          if (error.kind === 'security' && this.router.url.startsWith('/app/')) {
            await this.router.navigateByUrl('/app/login', { replaceUrl: true });
          }
        },
      );
    }
    return this.bootstrapPromise;
  }

  markActive(): void {
    this.logoutAttempts = 0;
    this.logoutState.set('idle');
    this.securityNotice.set(false);
    this.publish('active', 'login');
  }
  markAnonymous(cause: 'logout' | 'security' = 'logout'): void {
    this.publish('anonymous', cause);
  }

  async logout(): Promise<void> {
    if (this.logoutAttempts >= 2) return;
    this.logoutAttempts += 1;
    this.logoutState.set('pending');
    this.markAnonymous();
    try {
      await firstValueFrom(this.api.logout());
      this.logoutState.set('confirmed');
    } catch {
      this.logoutState.set('degraded');
    }
  }

  private publish(state: SessionState, cause: 'login' | 'logout' | 'security'): void {
    this.state.set(state);
    this.securityNotice.set(cause === 'security');
    this.revision.update((value) => value + 1);
    const revision = `${this.revision()}`;
    const event: TabEvent = { v: 1, state, cause, revision, sender: this.sender };
    this.lastEvent = event;
    this.channel?.postMessage(event);
  }
}
