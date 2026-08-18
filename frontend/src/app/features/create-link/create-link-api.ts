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

@Injectable()
export class CreateLinkApi {
  private readonly http = inject(HttpClient);

  create(destination: string): Observable<CreateLinkResponse> {
    const request: CreateLinkRequest = { destination: destination.trim() };
    return this.http.post<CreateLinkResponse>('/api/v1/links', request).pipe(
      map((response) => {
        if (!response || typeof response.code !== 'string' || !response.code.trim()) {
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
    default:
      return { kind: 'generic' };
  }
}

function isProblemDetails(value: unknown): value is ProblemDetails {
  return typeof value === 'object' && value !== null;
}
