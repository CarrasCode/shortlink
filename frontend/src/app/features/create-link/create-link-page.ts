import { CommonModule } from '@angular/common';
import { Component, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import {
  COLLISION_EXHAUSTED_MESSAGE,
  ALIAS_CONFLICT_MESSAGE,
  ALIAS_FORBIDDEN_MESSAGE,
  ALIAS_INVALID_MESSAGE,
  ALIAS_SIGN_IN_MESSAGE,
  CreateLinkApi,
  GENERIC_CREATE_LINK_MESSAGE,
  INVALID_DESTINATION_MESSAGE,
  STORAGE_UNAVAILABLE_MESSAGE,
  safePublicUrl,
} from './create-link-api';
import { JourneyState } from './create-link.models';
import { SessionStore } from '../auth/session-store';

@Component({
  selector: 'app-create-link-page',
  imports: [CommonModule, ReactiveFormsModule],
  providers: [CreateLinkApi],
  templateUrl: './create-link-page.html',
  styleUrl: './create-link-page.scss',
})
export class CreateLinkPage {
  protected readonly destination = new FormControl('', { nonNullable: true });
  protected readonly alias = new FormControl('', { nonNullable: true });
  protected readonly state = signal<JourneyState>({ phase: 'idle' });
  protected readonly session = inject(SessionStore);
  private readonly api = inject(CreateLinkApi);
  private attempt = 0;

  @ViewChild('result') private result?: ElementRef<HTMLElement>;
  @ViewChild('error') private error?: ElementRef<HTMLElement>;

  protected submit(): void {
    if (this.state().phase === 'pending') return;

    const value = this.destination.value.trim();
    if (!value) {
      this.state.set({ phase: 'error', message: 'Enter a destination URL.' });
      this.focusRegion('error');
      return;
    }

    const attempt = ++this.attempt;
    this.state.set({ phase: 'pending' });
    const alias =
      this.session.state() === 'active' && this.alias.value !== '' ? this.alias.value : undefined;
    this.api.create(value, alias).subscribe({
      next: (response) => {
        if (attempt !== this.attempt) return;
        const url = safePublicUrl(response.publicUrl);
        if (!url) {
          this.state.set({ phase: 'error', message: GENERIC_CREATE_LINK_MESSAGE });
          this.focusRegion('error');
          return;
        }
        this.state.set({ phase: 'success', url, copy: 'idle' });
        this.focusRegion('result');
      },
      error: (failure: { kind?: string }) => {
        if (attempt !== this.attempt) return;
        this.state.set({ phase: 'error', message: messageFor(failure.kind) });
        this.focusRegion('error');
      },
    });
  }

  protected async copy(): Promise<void> {
    const current = this.state();
    if (current.phase !== 'success') return;
    const attempt = this.attempt;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(current.url);
      if (attempt === this.attempt && this.state().phase === 'success') {
        this.state.update((state) =>
          state.phase === 'success' ? { ...state, copy: 'success' } : state,
        );
      }
    } catch {
      if (attempt === this.attempt && this.state().phase === 'success') {
        this.state.update((state) =>
          state.phase === 'success' ? { ...state, copy: 'failure' } : state,
        );
      }
    }
  }

  private focusRegion(region: 'result' | 'error'): void {
    setTimeout(() => {
      const element = region === 'result' ? this.result?.nativeElement : this.error?.nativeElement;
      element?.focus();
    });
  }
}

function messageFor(kind?: string): string {
  switch (kind) {
    case 'invalid-destination':
      return INVALID_DESTINATION_MESSAGE;
    case 'collision-exhausted':
      return COLLISION_EXHAUSTED_MESSAGE;
    case 'storage-unavailable':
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
    case 'alias-persistence-unavailable':
      return STORAGE_UNAVAILABLE_MESSAGE;
    case 'alias-persistence-failure':
      return GENERIC_CREATE_LINK_MESSAGE;
    default:
      return GENERIC_CREATE_LINK_MESSAGE;
  }
}
