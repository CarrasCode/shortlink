import { CanMatchFn, RedirectCommand, Router } from '@angular/router';
import { inject } from '@angular/core';

import { SessionStore } from './session-store';

export const forcedAnonymousGuard: CanMatchFn = () => {
  const store = inject(SessionStore);
  const router = inject(Router);
  return store.state() === 'active' ||
    new RedirectCommand(router.createUrlTree(['/app/login']), { replaceUrl: true });
};

export const authenticatedGuard: CanMatchFn = () => {
  const store = inject(SessionStore); const router = inject(Router);
  return store.state() === 'active' || new RedirectCommand(router.createUrlTree(['/app/login']), { replaceUrl: true });
};
