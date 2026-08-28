import { CommonModule } from '@angular/common';
import {
  AfterViewInit,
  Component,
  ElementRef,
  QueryList,
  ViewChild,
  ViewChildren,
  afterRenderEffect,
  inject,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { OwnerLinksStore } from './owner-links-store';
import { AnalyticsPanel } from '../../shared/analytics/analytics-panel';
import { DashboardLinkCreator } from './dashboard-link-creator';

@Component({
  selector: 'app-owner-links-page',
  imports: [CommonModule, ReactiveFormsModule, AnalyticsPanel, DashboardLinkCreator],
  providers: [OwnerLinksStore],
  templateUrl: './owner-links-page.html',
  styleUrl: './owner-links-page.scss',
})
export class OwnerLinksPage implements AfterViewInit {
  protected readonly store = inject(OwnerLinksStore);
  protected readonly search = new FormControl('', { nonNullable: true });
  @ViewChild('heading') heading?: ElementRef<HTMLElement>;
  @ViewChild('deleteDialog') deleteDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('emptyState') emptyState?: ElementRef<HTMLElement>;
  @ViewChildren('linkRow') linkRows?: QueryList<ElementRef<HTMLElement>>;
  private deleteTrigger?: HTMLButtonElement;
  private deletePending = false;
  private deleteFocusCode: string | null = null;
  private deletedItemIndex = -1;
  private pendingDeleteSuccess = false;
  private restoreDeleteTrigger = false;
  private handledMutationRevision = 0;
  protected readonly closingAnalyticsCode = signal<string | null>(null);
  protected formatDate(value: string | null): string {
    return value
      ? new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(
          new Date(value),
        )
      : 'No disponible';
  }
  protected submitSearch(): void {
    this.closingAnalyticsCode.set(null);
    this.store.searchTo(this.search.value);
  }
  protected clearSearch(): void {
    this.search.setValue('');
    this.closingAnalyticsCode.set(null);
    this.store.searchTo('');
  }
  protected filterTo(filter: Parameters<OwnerLinksStore['filterTo']>[0]): void {
    this.closingAnalyticsCode.set(null);
    this.store.filterTo(filter);
  }
  protected toggleAnalytics(code: string): void {
    if (this.store.analyticsCode() !== code) {
      this.closingAnalyticsCode.set(null);
      this.store.showAnalytics(code);
      return;
    }
    if (this.closingAnalyticsCode() === code) return;

    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.store.hideAnalytics();
      return;
    }
    this.closingAnalyticsCode.set(code);
  }
  protected finishAnalyticsClose(code: string, event: TransitionEvent): void {
    if (
      this.closingAnalyticsCode() !== code ||
      event.target !== event.currentTarget ||
      event.propertyName !== 'grid-template-rows'
    )
      return;
    this.closingAnalyticsCode.set(null);
    this.store.hideAnalytics();
  }
  protected previousPage(): void {
    this.closingAnalyticsCode.set(null);
    this.store.previousPage();
  }
  protected nextPage(): void {
    this.closingAnalyticsCode.set(null);
    this.store.nextPage();
  }
  protected requestDelete(code: string, event: Event): void {
    const items = this.store.items();
    this.deletedItemIndex = items.findIndex((item) => item.code === code);
    this.deleteFocusCode =
      items[this.deletedItemIndex + 1]?.code ?? items[this.deletedItemIndex - 1]?.code ?? null;
    this.deleteTrigger = event.currentTarget as HTMLButtonElement;
    this.pendingDeleteSuccess = false;
    this.restoreDeleteTrigger = false;
    this.store.start(code);
  }
  protected confirmDelete(code: string): void {
    this.deletePending = true;
    this.store.delete(code);
  }
  protected cancelDelete(event?: Event): void {
    event?.preventDefault();
    this.deletePending = false;
    this.restoreDeleteTrigger = true;
    this.store.cancel();
  }
  private readonly focusEffect = afterRenderEffect(() => {
    const p = this.store.phase();
    const revision = this.store.mutationRevision();
    this.store.items();
    if (p === 'error') document.getElementById('owner-error')?.focus();
    if (p === 'confirming') {
      const dialog = this.deleteDialog?.nativeElement;
      if (dialog && !dialog.open) {
        dialog.showModal();
        dialog.querySelector<HTMLButtonElement>('[data-action="cancel-delete"]')?.focus();
      }
    }
    if (revision > this.handledMutationRevision) {
      this.handledMutationRevision = revision;
      if (this.deletePending) {
        this.deletePending = false;
        this.pendingDeleteSuccess = true;
      } else {
        this.heading?.nativeElement.focus();
      }
    }
    if (this.pendingDeleteSuccess && (p === 'ready' || p === 'empty')) {
      this.pendingDeleteSuccess = false;
      this.focusAfterSuccessfulDelete();
      return;
    }
    if (this.deletePending && (p === 'ready' || p === 'empty')) {
      this.deletePending = false;
      this.focusDeleteTrigger();
    }
    if (this.restoreDeleteTrigger && (p === 'ready' || p === 'empty')) {
      this.restoreDeleteTrigger = false;
      this.focusDeleteTrigger();
    }
  });
  private focusAfterSuccessfulDelete(): void {
    const items = this.store.items();
    const preferredCode = items.some((item) => item.code === this.deleteFocusCode)
      ? this.deleteFocusCode
      : items[Math.min(this.deletedItemIndex, items.length - 1)]?.code;
    const row = this.linkRows
      ?.toArray()
      .find(
        (candidate) => candidate.nativeElement.dataset['linkCode'] === preferredCode,
      )?.nativeElement;
    const target =
      row?.querySelector<HTMLElement>('.short-url') ??
      row ??
      this.emptyState?.nativeElement ??
      this.heading?.nativeElement;
    target?.focus({ preventScroll: true });
  }
  private focusDeleteTrigger(): void {
    const target = this.deleteTrigger?.isConnected
      ? this.deleteTrigger
      : this.heading?.nativeElement;
    target?.focus({ preventScroll: true });
  }
  ngAfterViewInit() {
    this.store.boot();
    this.heading?.nativeElement.focus();
  }
}
