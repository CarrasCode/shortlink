import { Component, inject } from '@angular/core';

import { NotificationStore } from './notification-store';

@Component({
  selector: 'app-notification-host',
  templateUrl: './notification-host.html',
  styleUrl: './notification-host.scss',
})
export class NotificationHost {
  protected readonly store = inject(NotificationStore);
}
