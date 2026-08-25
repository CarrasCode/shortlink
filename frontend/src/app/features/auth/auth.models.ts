export type SessionState = 'anonymous' | 'active';
export type AuthFailure = { kind: 'generic' | 'network' | 'security' | 'verification-required' };
export type AuthCause = 'login' | 'logout' | 'security';

export interface TabEvent {
  v: 1;
  state: SessionState;
  cause: AuthCause;
  revision: string;
  sender: string;
}

export function isNewerTabEvent(event: TabEvent, previous: TabEvent): boolean {
  const eventRevision = Number(event.revision);
  const previousRevision = Number(previous.revision);
  if (!Number.isFinite(eventRevision) || !Number.isFinite(previousRevision)) return false;
  return eventRevision > previousRevision ||
    (eventRevision === previousRevision && event.sender > previous.sender);
}

export function forcedAnonymousUrl(url: string): { url: string; replaceUrl: true } | null {
  return url.startsWith('/app/') ? { url: '/app/login', replaceUrl: true } : null;
}
