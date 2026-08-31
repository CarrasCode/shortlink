export type ExpirationPolicy = 'ONE_DAY' | 'SEVEN_DAYS' | 'THIRTY_DAYS' | 'NINETY_DAYS' | 'NEVER';

export interface CreateLinkRequest {
  destination: string;
  alias?: string;
  expirationPolicy?: ExpirationPolicy;
}

export interface CreateLinkResponse {
  code: string;
  expiresAt: string | null;
  alias: string | null;
  publicUrl: string;
}

export interface ProblemDetails {
  code?: unknown;
  detail?: unknown;
  traceId?: unknown;
}

export type CreateLinkFailure = (
  | { kind: 'invalid-destination' }
  | { kind: 'collision-exhausted' }
  | { kind: 'storage-unavailable' }
  | { kind: 'alias-authentication-required' }
  | { kind: 'alias-verified-owner-required' }
  | { kind: 'alias-invalid-format' }
  | { kind: 'alias-structurally-forbidden' }
  | { kind: 'alias-reserved' }
  | { kind: 'alias-conflict' }
  | { kind: 'alias-persistence-unavailable' }
  | { kind: 'alias-persistence-failure' }
  | { kind: 'rate-limited'; retryAfterSeconds?: number }
  | { kind: 'generic' }
) & { status?: number };

export type JourneyState =
  | { phase: 'idle' | 'pending' }
  | {
      phase: 'success';
      url: string;
      qr: 'idle' | 'pending';
    }
  | { phase: 'error'; message: string; delivery: 'inline' | 'toast' };
