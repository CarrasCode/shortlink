import { Component, computed, input, output } from '@angular/core';

@Component({
  selector: 'app-password-toggle',
  template: `
    <button
      type="button"
      [attr.aria-label]="label()"
      [attr.aria-controls]="controls()"
      [attr.aria-pressed]="visible()"
      (click)="visibleChange.emit(!visible())"
    >
      @if (visible()) {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="m3 3 18 18M10.6 10.7a2 2 0 0 0 2.7 2.7M9.9 4.3A10.7 10.7 0 0 1 12 4c5.4 0 9 5.4 9 5.4a13.7 13.7 0 0 1-2.2 2.8M6.6 6.7A14.6 14.6 0 0 0 3 9.4s3.6 5.4 9 5.4c.8 0 1.6-.1 2.3-.3" />
        </svg>
      } @else {
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M3 12s3.6-5.4 9-5.4 9 5.4 9 5.4-3.6 5.4-9 5.4S3 12 3 12Z" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      }
    </button>
  `,
  styles: `
    :host { position: absolute; top: 50%; right: .2rem; transform: translateY(-50%); }
    button { display: grid; width: 2.75rem; height: 2.75rem; padding: 0; place-items: center; border: 0; border-radius: .55rem; color: var(--warm-gray); background: transparent; cursor: pointer; }
    button:hover { color: var(--coral-action); background: var(--soft-coral); }
    button:focus-visible { outline: 3px solid var(--coral-action); outline-offset: 1px; }
    svg { width: 1.35rem; height: 1.35rem; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  `,
})
export class PasswordToggle {
  readonly controls = input.required<string>();
  readonly visible = input.required<boolean>();
  readonly confirmation = input(false);
  readonly visibleChange = output<boolean>();
  protected readonly label = computed(() => {
    const action = this.visible() ? 'Ocultar' : 'Mostrar';
    return this.confirmation()
      ? `${action} confirmación de contraseña`
      : `${action} contraseña`;
  });
}
