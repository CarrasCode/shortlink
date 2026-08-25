import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RedirectCommand, provideRouter, Router } from '@angular/router';

import { AuthApi, mapAuthFailure } from './auth-api';
import { SessionStore } from './session-store';
import { forcedAnonymousGuard } from './auth.guard';
import { isNewerTabEvent, type TabEvent } from './auth.models';
import { AUTH_XSRF_CONFIG } from '../../app.config';

describe('authentication foundation', () => {
  let http: HttpTestingController;

  @Component({ template: '' })
  class RouteStub {}

  class TestBroadcastChannel {
    static readonly instances: TestBroadcastChannel[] = [];
    readonly messages: unknown[] = [];
    private listener?: (event: MessageEvent) => void;

    constructor(readonly name: string) {
      TestBroadcastChannel.instances.push(this);
    }

    addEventListener(_type: string, listener: (event: MessageEvent) => void): void {
      this.listener = listener;
    }

    postMessage(message: unknown): void {
      this.messages.push(message);
      for (const instance of TestBroadcastChannel.instances) {
        if (instance !== this && instance.name === this.name) {
          instance.listener?.({ data: message } as MessageEvent);
        }
      }
    }

    dispatch(message: TabEvent): void {
      this.listener?.({ data: message } as MessageEvent);
    }
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AuthApi, SessionStore, provideHttpClient(), provideHttpClientTesting(), provideRouter([
        { path: 'app/recover', component: RouteStub },
        { path: 'app/login', component: RouteStub },
      ])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses relative auth endpoints and credentials without persisting secrets', () => {
    TestBed.inject(AuthApi).login(' user@example.com ', 'password-123456').subscribe();
    const request = http.expectOne('/api/v1/auth/login');
    expect(request.request.url).not.toMatch(/^https?:/);
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.body).toEqual({ email: 'user@example.com', password: 'password-123456' });
    expect(Object.keys(localStorage)).toEqual([]);
    expect(Object.keys(sessionStorage)).toEqual([]);
    request.flush(null);
  });

  it('maps Problem Details to safe semantic failures only', () => {
    expect(mapAuthFailure({ error: { code: 'AUTHENTICATION_FAILED', detail: 'secret', traceId: 'id' } })).toEqual({ kind: 'generic' });
    expect(mapAuthFailure({ error: { code: 'EMAIL_VERIFICATION_REQUIRED', detail: 'secret' } })).toEqual({ kind: 'verification-required' });
    expect(mapAuthFailure({ error: { code: 'REFRESH_TOKEN_REUSE_DETECTED' } })).toEqual({ kind: 'security' });
    expect(mapAuthFailure({ status: 0 })).toEqual({ kind: 'network' });
    expect(mapAuthFailure({ error: { code: 'UNKNOWN', detail: 'internal' } })).toEqual({ kind: 'generic' });
  });

  it('keeps session state binary and performs one single-flight startup refresh', async () => {
    const store = TestBed.inject(SessionStore);
    expect(store.state()).toBe('anonymous');
    const first = store.bootstrap();
    const second = store.bootstrap();
    expect(first).toBe(second);
    const request = http.expectOne('/api/v1/auth/refresh');
    request.flush(null);
    await first;
    expect(store.state()).toBe('active');
    expect(store.bootstrap()).toBe(first);
  });

  it('forces a security-failed startup back to login without retrying refresh', async () => {
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/app/recover');
    const store = TestBed.inject(SessionStore);
    const bootstrap = store.bootstrap();
    http.expectOne('/api/v1/auth/refresh').flush({ code: 'REFRESH_TOKEN_REUSE_DETECTED' }, { status: 401, statusText: 'Unauthorized' });
    await bootstrap;
    expect(store.state()).toBe('anonymous');
    expect(store.securityNotice()).toBe(true);
    expect(router.url).toBe('/app/login');
  });

  it('treats a revoked startup session as a neutral security transition', async () => {
    document.cookie = 'XSRF-TOKEN=test-cookie';
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/app/recover');
    const store = TestBed.inject(SessionStore);
    const bootstrap = store.bootstrap();
    http.expectOne('/api/v1/auth/refresh').flush({ code: 'AUTHENTICATION_FAILED', detail: 'backend detail' }, { status: 401, statusText: 'Unauthorized' });
    await bootstrap;
    expect(store.state()).toBe('anonymous');
    expect(store.securityNotice()).toBe(true);
    expect(router.url).toBe('/app/login');
  });

  it('keeps logout anonymous and allows only one user retry after degradation', async () => {
    const store = TestBed.inject(SessionStore);
    store.markActive();
    const first = store.logout();
    expect(store.state()).toBe('anonymous');
    expect(store.logoutState()).toBe('pending');
    http.expectOne('/api/v1/auth/logout').flush(null, { status: 503, statusText: 'Unavailable' });
    await first;
    expect(store.state()).toBe('anonymous');
    expect(store.logoutState()).toBe('degraded');

    const retry = store.logout();
    http.expectOne('/api/v1/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await retry;
    expect(store.logoutState()).toBe('confirmed');

    await store.logout();
    http.expectNone('/api/v1/auth/logout');
  });

  it('merges a received event before publishing a later local transition', () => {
    const original = globalThis.BroadcastChannel;
    globalThis.BroadcastChannel = TestBroadcastChannel as unknown as typeof BroadcastChannel;
    try {
      const first = TestBed.runInInjectionContext(() => new SessionStore());
      const second = TestBed.runInInjectionContext(() => new SessionStore());
      first.markActive();
      second.markAnonymous();

      const secondChannel = TestBroadcastChannel.instances[1];
      const published = secondChannel.messages[0] as TabEvent;
      expect(published.revision).toBe('2');
      expect(second.state()).toBe('anonymous');
      expect(first.state()).toBe('anonymous');
    } finally {
      globalThis.BroadcastChannel = original;
      TestBroadcastChannel.instances.length = 0;
    }
  });

  it('ignores stale listener events and applies current secret-free events at runtime', () => {
    const original = globalThis.BroadcastChannel;
    globalThis.BroadcastChannel = TestBroadcastChannel as unknown as typeof BroadcastChannel;
    try {
      const store = TestBed.runInInjectionContext(() => new SessionStore());
      const channel = TestBroadcastChannel.instances[0];
      channel.dispatch({ v: 1, state: 'active', cause: 'login', revision: '2', sender: 'sender-b' });
      expect(store.state()).toBe('active');
      channel.dispatch({ v: 1, state: 'anonymous', cause: 'logout', revision: '1', sender: 'sender-z' });
      expect(store.state()).toBe('active');
      channel.dispatch({ v: 1, state: 'anonymous', cause: 'security', revision: '3', sender: 'sender-a' });
      expect(store.state()).toBe('anonymous');
      expect(store.securityNotice()).toBe(true);
    } finally {
      globalThis.BroadcastChannel = original;
      TestBroadcastChannel.instances.length = 0;
    }
  });

  it('uses replace history semantics for a forced security redirect at runtime', async () => {
    document.cookie = 'XSRF-TOKEN=test-cookie';
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/app/recover');
    const historyLength = history.length;
    const store = TestBed.inject(SessionStore);
    const bootstrap = store.bootstrap();
    http.expectOne('/api/v1/auth/refresh').flush({ code: 'AUTHENTICATION_FAILED' }, { status: 401, statusText: 'Unauthorized' });
    await bootstrap;
    expect(router.url).toBe('/app/login');
    expect(history.length).toBe(historyLength);
  });

  it('orders secret-free cross-tab events using explicit revision and sender fields', () => {
    const current: TabEvent = { v: 1, state: 'active', cause: 'login', revision: '2', sender: 'sender-b-with-hyphens' };
    expect(isNewerTabEvent(current, { ...current, revision: '1', sender: 'sender-a-with-hyphens' })).toBe(true);
    expect(isNewerTabEvent(current, { ...current, revision: '2', sender: 'sender-a-with-hyphens' })).toBe(true);
    expect(isNewerTabEvent(current, current)).toBe(false);
    expect(JSON.stringify(current)).not.toMatch(/token|secret|cookie/i);
  });

  it('returns a replaceUrl redirect from the actual anonymous guard', () => {
    const result = TestBed.runInInjectionContext(() => forcedAnonymousGuard({} as never, [] as never, {} as never));
    expect(result).toBeInstanceOf(RedirectCommand);
    expect((result as RedirectCommand).navigationBehaviorOptions?.replaceUrl).toBe(true);
    expect((result as RedirectCommand).redirectTo).toEqual(TestBed.inject(Router).createUrlTree(['/app/login']));
  });

  it('uses the delivered readable XSRF cookie contract', () => {
    expect(AUTH_XSRF_CONFIG).toEqual({ cookieName: 'XSRF-TOKEN', headerName: 'X-XSRF-TOKEN' });
  });
});
