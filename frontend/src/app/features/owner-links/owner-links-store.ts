import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { SessionStore } from '../auth/session-store';
import { Analytics, OwnerLinksApi, Filter, Link, Profile } from './owner-links-api';
import { NotificationStore } from '../../shared/notifications/notification-store';

export type AnalyticsState =
  { phase: 'loading' } | { phase: 'ready'; data: Analytics } | { phase: 'error' };

@Injectable()
export class OwnerLinksStore {
  readonly filter = signal<Filter>('active');
  readonly query = signal('');
  readonly items = signal<Link[]>([]);
  readonly next = signal<string | null>(null);
  readonly profile = signal<Profile | null>(null);
  readonly phase = signal<'loading' | 'ready' | 'empty' | 'error' | 'confirming' | 'mutating'>(
    'loading',
  );
  readonly confirmationCode = signal<string | null>(null);
  readonly listError = signal('');
  readonly analyticsCode = signal<string | null>(null);
  readonly analyticsState = signal<AnalyticsState | null>(null);
  readonly ownerAnalyticsState = signal<AnalyticsState>({ phase: 'loading' });
  readonly canPrevious = computed(() => this.historyDepth() > 1);
  readonly mutationRevision = signal(0);
  private readonly historyDepth = signal(1);
  private history: (string | undefined)[] = [undefined];
  private api = inject(OwnerLinksApi);
  private router = inject(Router);
  private session = inject(SessionStore);
  private notifications = inject(NotificationStore);
  private listRequest = 0;
  private analyticsRequest = 0;
  private ownerAnalyticsRequest = 0;
  load(filter = this.filter(), cursor?: string): void {
    const request = ++this.listRequest;
    this.hideAnalytics();
    this.filter.set(filter);
    this.listError.set('');
    this.phase.set('loading');
    this.api.list(filter, this.query(), cursor).subscribe({
      next: (p) => {
        if (request !== this.listRequest) return;
        this.items.set(p.items);
        this.next.set(p.nextCursor);
        this.phase.set(p.items.length ? 'ready' : 'empty');
      },
      error: (e) => {
        if (request === this.listRequest) this.failList(e);
      },
    });
  }
  start(code: string): void {
    this.confirmationCode.set(code);
    this.phase.set('confirming');
  }
  cancel(): void {
    this.confirmationCode.set(null);
    this.phase.set(this.items().length ? 'ready' : 'empty');
  }
  delete(code: string): void {
    this.phase.set('mutating');
    this.api.delete(code).subscribe({
      next: () => {
        this.confirmationCode.set(null);
        this.notifications.success('Enlace eliminado.');
        this.mutationRevision.update((v) => v + 1);
        this.load(this.filter());
      },
      error: (e) => this.failMutation(e, 'No pudimos eliminar el enlace. Inténtalo de nuevo.'),
    });
  }
  restore(code: string): void {
    this.phase.set('mutating');
    this.api.restore(code).subscribe({
      next: () => {
        this.notifications.success('Enlace restaurado.');
        this.mutationRevision.update((v) => v + 1);
        this.load(this.filter());
      },
      error: (e) => this.failMutation(e, 'No pudimos restaurar el enlace. Inténtalo de nuevo.'),
    });
  }
  showAnalytics(code: string): void {
    const request = ++this.analyticsRequest;
    this.analyticsCode.set(code);
    this.analyticsState.set({ phase: 'loading' });
    this.api.analytics(code).subscribe({
      next: (data) => {
        if (request === this.analyticsRequest) this.analyticsState.set({ phase: 'ready', data });
      },
      error: () => {
        if (request === this.analyticsRequest) this.analyticsState.set({ phase: 'error' });
      },
    });
  }
  hideAnalytics(): void {
    this.analyticsRequest += 1;
    this.analyticsCode.set(null);
    this.analyticsState.set(null);
  }
  loadOwnerAnalytics(): void {
    const request = ++this.ownerAnalyticsRequest;
    this.ownerAnalyticsState.set({ phase: 'loading' });
    this.api.ownerAnalytics().subscribe({
      next: (data) => {
        if (request === this.ownerAnalyticsRequest)
          this.ownerAnalyticsState.set({ phase: 'ready', data });
      },
      error: (e) => {
        if (request !== this.ownerAnalyticsRequest) return;
        if (e.status === 401) this.loseSession();
        else this.ownerAnalyticsState.set({ phase: 'error' });
      },
    });
  }
  linkCreated(): void {
    this.mutationRevision.update((value) => value + 1);
    this.load(this.filter());
    this.loadOwnerAnalytics();
  }
  filterTo(filter: Filter): void {
    this.history = [undefined];
    this.historyDepth.set(1);
    this.hideAnalytics();
    this.load(filter);
  }
  searchTo(query: string): void {
    this.query.set(query.trim());
    this.history = [undefined];
    this.historyDepth.set(1);
    this.hideAnalytics();
    this.load(this.filter());
  }
  nextPage(): void {
    const c = this.next();
    if (c) {
      this.history.push(c);
      this.historyDepth.set(this.history.length);
      this.load(this.filter(), c);
    }
  }
  previousPage(): void {
    if (this.canPrevious()) {
      this.history.pop();
      this.historyDepth.set(this.history.length);
      this.load(this.filter(), this.history.at(-1));
    }
  }
  boot(): void {
    this.api.profile().subscribe({
      next: (p) => {
        this.profile.set(p);
        this.load();
        this.loadOwnerAnalytics();
      },
      error: (e) => this.failList(e),
    });
  }
  private failList(e: { status?: number }): void {
    if (e.status === 401) {
      this.loseSession();
      return;
    }
    this.listError.set('No pudimos cargar tus enlaces. Inténtalo de nuevo.');
    this.phase.set('error');
  }

  private failMutation(e: { status?: number }, message: string): void {
    if (e.status === 401) {
      this.loseSession();
      return;
    }
    this.confirmationCode.set(null);
    this.phase.set(this.items().length ? 'ready' : 'empty');
    this.notifications.error(message);
  }

  private loseSession(): void {
    this.session.markAnonymous('security');
    void this.router.navigateByUrl('/app/login', { replaceUrl: true });
  }
}
