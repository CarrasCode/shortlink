import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type Filter = 'active' | 'expired' | 'all';
export type Reputation = {
  status: 'PENDING' | 'REVIEWED' | 'BLOCKED';
  checkedAt: string | null;
  verdictExpiresAt: string | null;
};
export type Link = {
  code: string;
  alias: string | null;
  shortUrl: string;
  destination: string;
  createdAt: string;
  expiresAt: string | null;
  status: 'ACTIVE' | 'EXPIRED' | 'DELETED';
  deletedAt: string | null;
  restoreUntil: string | null;
  reputation: Reputation | null;
};
export type Page = { items: Link[]; nextCursor: string | null };
export type Profile = { email: string; emailVerified: true };
export type Analytics = {
  lifetimeTotal: number;
  daily: { date: string; count: number }[];
  countries: Record<string, number>;
  botTotals: Record<string, number>;
  retentionStart: string;
  dataAsOf: string;
  stale: boolean;
};

@Injectable({ providedIn: 'root' })
export class OwnerLinksApi {
  private readonly http = inject(HttpClient);
  profile(): Observable<Profile> {
    return this.http.get<Profile>('/api/v1/me');
  }
  list(filter: Filter, query: string, cursor?: string): Observable<Page> {
    let params = new HttpParams().set('filter', filter).set('limit', 20);
    if (query) params = params.set('q', query);
    if (cursor) params = params.set('cursor', cursor);
    return this.http.get<Page>('/api/v1/me/links', { params });
  }
  delete(code: string): Observable<void> {
    return this.http.delete<void>(`/api/v1/me/links/${code}`);
  }
  restore(code: string): Observable<void> {
    return this.http.post<void>(`/api/v1/me/links/${code}/restore`, {});
  }
  analytics(code: string): Observable<Analytics> {
    return this.http.get<Analytics>(`/api/v1/me/links/${code}/analytics`);
  }
  ownerAnalytics(): Observable<Analytics> {
    return this.http.get<Analytics>('/api/v1/me/analytics');
  }
}
