import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';

import {
  CreateLinkFailure,
  CreateLinkRequest,
  CreateLinkResponse,
  ProblemDetails,
} from './create-link.models';

export const GENERIC_CREATE_LINK_MESSAGE = 'We could not create that short link. Please try again.';
export const INVALID_DESTINATION_MESSAGE = 'That destination is not valid.';
export const COLLISION_EXHAUSTED_MESSAGE =
  'We could not find an available short code. Please try again.';
export const STORAGE_UNAVAILABLE_MESSAGE =
  'ShortLink is temporarily unavailable. Please try again shortly.';
export const ALIAS_SIGN_IN_MESSAGE = 'Sign in with a verified account to create a custom alias.';
export const ALIAS_INVALID_MESSAGE =
  'Use 3 to 32 letters, numbers, or hyphens, starting and ending with a letter or number.';
export const ALIAS_FORBIDDEN_MESSAGE = 'That alias cannot be used.';
export const ALIAS_CONFLICT_MESSAGE = 'That alias is unavailable. Choose another one.';

@Injectable()
export class CreateLinkApi {
  private readonly http = inject(HttpClient);

  create(destination: string, alias?: string): Observable<CreateLinkResponse> {
    const request: CreateLinkRequest = { destination: destination.trim() };
    if (alias !== undefined) request.alias = alias;
    return this.http.post<CreateLinkResponse>('/api/v1/links', request).pipe(
      map((response) => {
        if (
          !response ||
          typeof response.code !== 'string' ||
          !response.code.trim() ||
          safePublicUrl(response.publicUrl) === null
        ) {
          throw { kind: 'generic' } satisfies CreateLinkFailure;
        }
        return response;
      }),
      catchError((error: unknown) => throwError(() => mapCreateLinkFailure(error))),
    );
  }
}

export function mapCreateLinkFailure(error: unknown): CreateLinkFailure {
  const body = error instanceof HttpErrorResponse ? error.error : error;
  const code = isProblemDetails(body) && typeof body.code === 'string' ? body.code : undefined;

  switch (code) {
    case 'INVALID_DESTINATION':
      return { kind: 'invalid-destination' };
    case 'CODE_COLLISION_EXHAUSTED':
      return { kind: 'collision-exhausted' };
    case 'LINK_STORAGE_UNAVAILABLE':
      return { kind: 'storage-unavailable' };
    case 'ALIAS_AUTHENTICATION_REQUIRED':
      return { kind: 'alias-authentication-required' };
    case 'ALIAS_VERIFIED_OWNER_REQUIRED':
      return { kind: 'alias-verified-owner-required' };
    case 'ALIAS_INVALID_FORMAT':
      return { kind: 'alias-invalid-format' };
    case 'ALIAS_STRUCTURALLY_FORBIDDEN':
      return { kind: 'alias-structurally-forbidden' };
    case 'ALIAS_RESERVED':
      return { kind: 'alias-reserved' };
    case 'ALIAS_CANONICAL_CONFLICT':
      return { kind: 'alias-conflict' };
    case 'ALIAS_PERSISTENCE_UNAVAILABLE':
      return { kind: 'alias-persistence-unavailable' };
    case 'ALIAS_PERSISTENCE_FAILURE':
      return { kind: 'alias-persistence-failure' };
    default:
      return { kind: 'generic' };
  }
}

export function safePublicUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password)
      return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function isProblemDetails(value: unknown): value is ProblemDetails {
  return typeof value === 'object' && value !== null;
}
