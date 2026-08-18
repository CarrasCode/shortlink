export interface CreateLinkRequest {
  destination: string;
}

export interface CreateLinkResponse {
  code: string;
  expiresAt: string;
}

export interface ProblemDetails {
  code?: unknown;
  detail?: unknown;
  traceId?: unknown;
}

export type CreateLinkFailure =
  | { kind: 'invalid-destination' }
  | { kind: 'collision-exhausted' }
  | { kind: 'storage-unavailable' }
  | { kind: 'generic' };

export type JourneyState =
  | { phase: 'idle' | 'pending' }
  | { phase: 'success'; url: string; copy: 'idle' | 'success' | 'failure' }
  | { phase: 'error'; message: string };
