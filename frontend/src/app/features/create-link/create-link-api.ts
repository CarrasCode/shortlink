import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';

import {
  CreateLinkFailure,
  CreateLinkRequest,
  CreateLinkResponse,
  ExpirationPolicy,
  ProblemDetails,
} from './create-link.models';

export const GENERIC_CREATE_LINK_MESSAGE = 'No pudimos crear el enlace corto. Inténtalo de nuevo.';
export const INVALID_DESTINATION_MESSAGE = 'La URL de destino no es válida.';
export const COLLISION_EXHAUSTED_MESSAGE =
  'No encontramos un código corto disponible. Inténtalo de nuevo.';
export const STORAGE_UNAVAILABLE_MESSAGE =
  'curtu no está disponible temporalmente. Inténtalo de nuevo en unos minutos.';
export const ALIAS_SIGN_IN_MESSAGE = 'Inicia sesión con una cuenta verificada para crear un alias.';
export const ALIAS_INVALID_MESSAGE =
  'Usa entre 3 y 32 letras, números o guiones. Empieza y termina con una letra o un número.';
export const ALIAS_FORBIDDEN_MESSAGE = 'Ese alias no se puede usar.';
export const ALIAS_CONFLICT_MESSAGE = 'Ese alias no está disponible. Elige otro.';
export const RATE_LIMITED_CREATE_LINK_MESSAGE =
  'No pudimos crear el enlace corto ahora. Inténtalo de nuevo más tarde.';

@Injectable()
export class CreateLinkApi {
  private readonly http = inject(HttpClient);

  create(
    destination: string,
    alias?: string,
    expirationPolicy?: ExpirationPolicy,
  ): Observable<CreateLinkResponse> {
    const request: CreateLinkRequest = { destination: destination.trim() };
    if (alias !== undefined) request.alias = alias;
    if (expirationPolicy !== undefined) request.expirationPolicy = expirationPolicy;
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
  const status = error instanceof HttpErrorResponse ? error.status : undefined;

  if (status === 429 && code === 'LINK_CREATION_RATE_LIMITED') {
    const retryAfterSeconds = parseRetryAfter(
      error instanceof HttpErrorResponse ? error.headers.get('Retry-After') : null,
    );
    return {
      kind: 'rate-limited',
      ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
      status,
    };
  }

  switch (code) {
    case 'INVALID_DESTINATION':
      return { kind: 'invalid-destination', status };
    case 'CODE_COLLISION_EXHAUSTED':
      return { kind: 'collision-exhausted', status };
    case 'LINK_STORAGE_UNAVAILABLE':
      return { kind: 'storage-unavailable', status };
    case 'ALIAS_AUTHENTICATION_REQUIRED':
      return { kind: 'alias-authentication-required', status };
    case 'ALIAS_VERIFIED_OWNER_REQUIRED':
      return { kind: 'alias-verified-owner-required', status };
    case 'ALIAS_INVALID_FORMAT':
      return { kind: 'alias-invalid-format', status };
    case 'ALIAS_STRUCTURALLY_FORBIDDEN':
      return { kind: 'alias-structurally-forbidden', status };
    case 'ALIAS_RESERVED':
      return { kind: 'alias-reserved', status };
    case 'ALIAS_CANONICAL_CONFLICT':
      return { kind: 'alias-conflict', status };
    case 'ALIAS_PERSISTENCE_UNAVAILABLE':
      return { kind: 'alias-persistence-unavailable', status };
    case 'ALIAS_PERSISTENCE_FAILURE':
      return { kind: 'alias-persistence-failure', status };
    default:
      return { kind: 'generic', status };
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

export function createLinkMessageFor(kind?: string): string {
  switch (kind) {
    case 'invalid-destination':
      return INVALID_DESTINATION_MESSAGE;
    case 'collision-exhausted':
      return COLLISION_EXHAUSTED_MESSAGE;
    case 'storage-unavailable':
    case 'alias-persistence-unavailable':
      return STORAGE_UNAVAILABLE_MESSAGE;
    case 'alias-authentication-required':
    case 'alias-verified-owner-required':
      return ALIAS_SIGN_IN_MESSAGE;
    case 'alias-invalid-format':
      return ALIAS_INVALID_MESSAGE;
    case 'alias-structurally-forbidden':
    case 'alias-reserved':
      return ALIAS_FORBIDDEN_MESSAGE;
    case 'alias-conflict':
      return ALIAS_CONFLICT_MESSAGE;
    case 'rate-limited':
      return RATE_LIMITED_CREATE_LINK_MESSAGE;
    default:
      return GENERIC_CREATE_LINK_MESSAGE;
  }
}

export function parseRetryAfter(value: string | null): number | undefined {
  if (value === null || !/^\d+$/.test(value.trim())) return undefined;
  const seconds = Number(value.trim());
  return Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 86_400 ? seconds : undefined;
}

export function isCreateLinkInputCorrection(kind?: string): boolean {
  return [
    'invalid-destination',
    'alias-authentication-required',
    'alias-verified-owner-required',
    'alias-invalid-format',
    'alias-structurally-forbidden',
    'alias-reserved',
    'alias-conflict',
  ].includes(kind ?? '');
}

function isProblemDetails(value: unknown): value is ProblemDetails {
  return typeof value === 'object' && value !== null;
}
