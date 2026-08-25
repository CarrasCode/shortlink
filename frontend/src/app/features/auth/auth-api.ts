import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';

import { AuthFailure } from './auth.models';

type Credentials = { email: string; password: string };

@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  register(email: string, password: string): Observable<void> { return this.post('/register', { email, password }); }
  login(email: string, password: string): Observable<void> { return this.post('/login', { email: email.trim(), password }); }
  resendVerification(email: string): Observable<void> { return this.post('/resend-verification', { email: email.trim() }); }
  verify(token: string): Observable<void> { return this.post('/verify', { token }); }
  recover(email: string): Observable<void> { return this.post('/recover', { email: email.trim() }); }
  reset(token: string, password: string): Observable<void> { return this.post('/reset', { token, password }); }
  refresh(): Observable<void> {
    const hasSessionCookie = typeof document !== 'undefined' && document.cookie.includes('XSRF-TOKEN=');
    return this.http.post<void>('/api/v1/auth/refresh', null, { withCredentials: true }).pipe(this.safeErrors(true, hasSessionCookie));
  }
  logout(): Observable<void> { return this.post('/logout', {}); }

  private post(path: string, body: Credentials | { email: string } | { token: string } | { token: string; password: string } | Record<string, never>): Observable<void> {
    return this.http.post<void>(`/api/v1/auth${path}`, body, { withCredentials: true }).pipe(this.safeErrors());
  }

  private safeErrors<T>(refreshFailure = false, hasSessionCookie = true): (source: Observable<T>) => Observable<T> {
    return catchError((error: unknown) => throwError(() => mapAuthFailure(error, refreshFailure, hasSessionCookie)));
  }
}

export function mapAuthFailure(error: unknown, refreshFailure = false, hasSessionCookie = true): AuthFailure {
  const response = error instanceof HttpErrorResponse ? error : undefined;
  const body = (response?.error ?? (error as { error?: unknown })?.error) as { code?: unknown } | undefined;
  if (body?.code === 'EMAIL_VERIFICATION_REQUIRED') return { kind: 'verification-required' };
  if (body?.code === 'REFRESH_TOKEN_REUSE_DETECTED') return { kind: 'security' };
  if (refreshFailure && hasSessionCookie && body?.code === 'AUTHENTICATION_FAILED') return { kind: 'security' };
  if (response?.status === 0 || (error as { status?: number })?.status === 0) return { kind: 'network' };
  return { kind: 'generic' };
}
