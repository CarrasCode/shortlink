import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, ViewChild, effect, inject } from '@angular/core';
import { OwnerLinksStore } from './owner-links-store';
import { AnalyticsPanel } from '../../shared/analytics/analytics-panel';
import { DashboardLinkCreator } from './dashboard-link-creator';

@Component({
  selector: 'app-owner-links-page',
  imports: [CommonModule, AnalyticsPanel, DashboardLinkCreator],
  providers: [OwnerLinksStore],
  templateUrl: './owner-links-page.html',
  styleUrl: './owner-links-page.scss',
})
export class OwnerLinksPage implements AfterViewInit {
  protected readonly store = inject(OwnerLinksStore);
  @ViewChild('heading') heading?: ElementRef<HTMLElement>;
  protected formatDate(value: string | null): string {
    return value
      ? new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(
          new Date(value),
        )
      : 'No disponible';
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
