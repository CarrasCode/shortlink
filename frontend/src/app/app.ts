import { Component, effect, inject, untracked } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

import { SessionStore } from './features/auth/session-store';
import { NotificationHost } from './shared/notifications/notification-host';
import { NotificationStore } from './shared/notifications/notification-store';

@Component({
  selector: 'app-root',
  imports: [NotificationHost, RouterLink, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly title = 'curtu.';
  protected readonly session = inject(SessionStore);
  private readonly notifications = inject(NotificationStore);

  constructor() {
    effect(() => {
      const hasSecurityNotice = this.session.securityNotice();
      untracked(() => {
        if (hasSecurityNotice) {
          this.notifications.error(
            'No pudimos restaurar tu sesión. Inicia sesión de nuevo.',
            'session-security',
          );
        } else {
          this.notifications.dismissByKey('session-security');
        }
      });
    });
  }
}
