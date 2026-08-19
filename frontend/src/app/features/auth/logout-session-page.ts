import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessionStore } from './session-store';

@Component({
  selector: 'app-logout-session-page',
  imports: [RouterLink],
  templateUrl: './logout-session-page.html',
  styleUrl: './auth-page.scss',
})
export class LogoutSessionPage {
  protected readonly store = inject(SessionStore);

  protected signOut(): void { void this.store.logout(); }
}
