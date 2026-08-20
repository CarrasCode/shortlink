import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type Filter = 'active' | 'expired' | 'all';
export type Link = {
  code: string;
  alias: string | null;
  shortUrl: string;
  destination: string;
  createdAt: string;
  expiresAt: string;
  status: 'ACTIVE' | 'EXPIRED' | 'DELETED';
  deletedAt: string | null;
  restoreUntil: string | null;
};
export type Page = { items: Link[]; nextCursor: string | null };
export type Profile = { email: string; emailVerified: true };

@Injectable({ providedIn: 'root' })
export class OwnerLinksApi {
  private readonly http = inject(HttpClient);
  profile(): Observable<Profile> {
    return this.http.get<Profile>('/api/v1/me');
  }
  list(filter: Filter, cursor?: string): Observable<Page> {
    let params = new HttpParams().set('filter', filter).set('limit', 20);
    if (cursor) params = params.set('cursor', cursor);
    return this.http.get<Page>('/api/v1/me/links', { params });
  }
  delete(code: string): Observable<void> {
    return this.http.delete<void>(`/api/v1/me/links/${code}`);
  }
  restore(code: string): Observable<void> {
    return this.http.post<void>(`/api/v1/me/links/${code}/restore`, {});
  }
}
