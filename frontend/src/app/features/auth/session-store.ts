import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AuthApi } from './auth-api';
import { isNewerTabEvent, type SessionState, type TabEvent } from './auth.models';

@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly api = inject(AuthApi);
  private readonly channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('shortlink-auth');
  private readonly sender = crypto.randomUUID();
  private readonly revision = signal(0);
  private bootstrapPromise?: Promise<void>;
  private lastEvent?: TabEvent;
  readonly state = signal<SessionState>('anonymous');
  readonly securityNotice = signal(false);

  constructor() {
    this.channel?.addEventListener('message', (event: MessageEvent<TabEvent>) => {
      if (!this.lastEvent || isNewerTabEvent(event.data, this.lastEvent)) {
        this.lastEvent = event.data;
        this.revision.update((value) => Math.max(value, Number(event.data.revision)));
        this.state.set(event.data.state);
        this.securityNotice.set(event.data.cause === 'security');
      }
    });
  }

  bootstrap(): Promise<void> {
    if (!this.bootstrapPromise) {
      this.bootstrapPromise = firstValueFrom(this.api.refresh()).then(
        () => this.state.set('active'),
        (error: { kind?: string }) => {
          this.state.set('anonymous');
          this.securityNotice.set(error.kind === 'security');
        },
      );
    }
    return this.bootstrapPromise;
  }

  markActive(): void { this.publish('active', 'login'); }
  markAnonymous(cause: 'logout' | 'security' = 'logout'): void { this.publish('anonymous', cause); }

  private publish(state: SessionState, cause: 'login' | 'logout' | 'security'): void {
    this.state.set(state);
    this.revision.update((value) => value + 1);
    const revision = `${this.revision()}`;
    const event: TabEvent = { v: 1, state, cause, revision, sender: this.sender };
    this.lastEvent = event;
    this.channel?.postMessage(event);
  }
}
