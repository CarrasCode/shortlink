import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, ViewChild, effect, inject } from '@angular/core';
import { OwnerLinksStore } from './owner-links-store';

@Component({
  selector: 'app-owner-links-page',
  imports: [CommonModule],
  providers: [OwnerLinksStore],
  template: ` <section class="dashboard" aria-labelledby="dashboard-title">
    <p class="eyebrow">Owner dashboard</p>
    <h2 #heading id="dashboard-title" tabindex="-1">Your links</h2>
    @if (store.profile(); as p) {
      <p class="email">
        Verified email: <strong>{{ p.email }}</strong>
      </p>
    }
    <label for="filter">Show links</label
    ><select
      id="filter"
      [value]="store.filter()"
      (change)="store.filterTo($any($event.target).value)"
    >
      <option value="active">Active</option>
      <option value="expired">Expired</option>
      <option value="all">All, including deleted</option>
    </select>
    <p class="live" role="status" aria-live="polite">
      {{ store.phase() === 'loading' ? 'Loading your links…' : store.message() }}
    </p>
    @if (store.phase() === 'error') {
      <p id="owner-error" #error role="alert" aria-live="assertive" tabindex="-1">
        {{ store.message() }}
      </p>
    }
    @if (store.phase() === 'empty') {
      <p class="empty">No {{ store.filter() }} links yet.</p>
    }
    @if (store.phase() === 'confirming') {
      <div id="delete-confirm" class="confirm" role="alert" aria-live="assertive" tabindex="-1">
        <p>Delete link {{ store.message() }}?</p>
        <button type="button" (click)="store.delete(store.message())">Delete link</button
        ><button type="button" (click)="store.cancel()">Cancel</button>
      </div>
    }
    <ul>
      @for (link of store.items(); track link.code) {
        <li>
          <dl>
            <dt>Short URL</dt>
            <dd>
              <a [href]="link.shortUrl">{{ link.shortUrl }}</a>
            </dd>
            @if (link.alias) {
              <dt>Alias</dt>
              <dd>{{ link.alias }}</dd>
            }
            <dt>Destination</dt>
            <dd>{{ link.destination }}</dd>
            <dt>Code and status</dt>
            <dd>{{ link.code }} — {{ link.status }}</dd>
            <dt>Created</dt>
            <dd>{{ formatDate(link.createdAt) }}</dd>
            <dt>Expires</dt>
            <dd>{{ formatDate(link.expiresAt) }}</dd>
            @if (link.status === 'DELETED') {
              <dt>Deleted</dt>
              <dd>{{ formatDate(link.deletedAt) }}</dd>
              <dt>Restore available until</dt>
              <dd>{{ formatDate(link.restoreUntil) }}</dd>
            }
          </dl>
          @if (link.status === 'DELETED') {
            <button
              type="button"
              data-action="restore"
              [disabled]="store.phase() === 'mutating'"
              (click)="store.restore(link.code)"
            >
              Restore
            </button>
          } @else {
            <button
              type="button"
              [disabled]="store.phase() === 'mutating'"
              (click)="store.start(link.code)"
            >
              Delete
            </button>
          }
        </li>
      }
    </ul>
    <nav aria-label="Link pages">
      <button type="button" (click)="store.previousPage()" [disabled]="!store.canPrevious()">
        Previous</button
      ><button type="button" (click)="store.nextPage()" [disabled]="!store.next()">Next</button>
    </nav>
  </section>`,
  styles: [
    `
      .dashboard {
        padding-block: 2rem;
      }
      .eyebrow {
        color: #d4532f;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.14em;
      }
      .email,
      li {
        padding: 1rem;
        border: 2px solid #17211b;
        background: #fffdf5;
      }
      select,
      button {
        padding: 0.7rem;
        font: inherit;
        font-weight: 700;
      }
      ul {
        display: grid;
        gap: 1rem;
        padding: 0;
        list-style: none;
      }
      li {
        display: grid;
        gap: 0.5rem;
      }
      dl {
        display: grid;
        grid-template-columns: max-content 1fr;
        gap: 0.4rem 1rem;
      }
      dt {
        font-weight: 700;
      }
      dd {
        margin: 0;
        overflow-wrap: anywhere;
      }
      li a {
        font-size: 1.1rem;
        font-weight: 700;
        color: inherit;
      }
      .live {
        min-height: 1.5rem;
      }
      .confirm {
        padding: 1rem;
        border: 4px solid #d4532f;
      }
      button:focus-visible,
      a:focus-visible,
      select:focus-visible,
      [tabindex='-1']:focus-visible {
        outline: 0.25rem solid #d4532f;
        outline-offset: 0.2rem;
      }
    `,
  ],
})
export class OwnerLinksPage implements AfterViewInit {
  protected readonly store = inject(OwnerLinksStore);
  @ViewChild('heading') heading?: ElementRef<HTMLElement>;
  protected formatDate(value: string | null): string {
    return value
      ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
          new Date(value),
        )
      : 'Not available';
  }
  private readonly focusEffect = effect(() => {
    const p = this.store.phase();
    const revision = this.store.mutationRevision();
    if (p === 'error' || p === 'confirming')
      setTimeout(() =>
        document.getElementById(p === 'error' ? 'owner-error' : 'delete-confirm')?.focus(),
      );
    if (revision > 0) setTimeout(() => this.heading?.nativeElement.focus());
  });
  ngAfterViewInit() {
    this.store.boot();
    this.heading?.nativeElement.focus();
  }
}
