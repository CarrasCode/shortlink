import { signal } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';

export const PASSWORD_HINT = 'Usa al menos 12 caracteres.';
export const GENERIC_AUTH_ERROR = 'No pudimos completar la acción. Inténtalo de nuevo.';

export abstract class AuthPageBase {
  protected readonly email = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] });
  protected readonly password = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(12)] });
  protected readonly state = signal<'idle' | 'pending' | 'error' | 'accepted'>('idle');
  protected readonly showPassword = signal(false);

  protected invalid(control: FormControl<string>): boolean {
    return control.invalid && (control.touched || this.state() === 'error');
  }

  protected markInvalid(form: FormGroup): boolean {
    form.markAllAsTouched();
    if (form.invalid) this.state.set('error');
    return form.invalid;
  }

  protected focus(id: string): void { document.getElementById(id)?.focus(); }
}
