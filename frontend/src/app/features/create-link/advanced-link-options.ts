import { Component, ElementRef, ViewChild, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { ExpirationPolicy } from './create-link.models';

@Component({
  selector: 'app-advanced-link-options',
  imports: [ReactiveFormsModule],
  templateUrl: './advanced-link-options.html',
  styleUrl: './advanced-link-options.scss',
})
export class AdvancedLinkOptions {
  readonly alias = input.required<FormControl<string>>();
  readonly expirationPolicy = input.required<FormControl<ExpirationPolicy>>();
  readonly aliasSuggestions = input.required<readonly string[]>();
  readonly regionId = input.required<string>();
  protected readonly expanded = signal(false);

  @ViewChild('aliasInput') private aliasInput?: ElementRef<HTMLInputElement>;

  protected toggle(): void {
    this.expanded.update((expanded) => !expanded);
  }

  protected applyAliasSuggestion(suggestion: string): void {
    this.alias().setValue(suggestion);
    this.aliasInput?.nativeElement.focus();
  }
}
