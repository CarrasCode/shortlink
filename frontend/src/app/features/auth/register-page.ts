import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthApi } from './auth-api';
import { AuthPageBase, GENERIC_AUTH_ERROR, PASSWORD_HINT } from './auth-page-base';

@Component({ selector: 'app-register-page', imports: [CommonModule, ReactiveFormsModule, RouterLink], templateUrl: './register-page.html', styleUrl: './auth-page.scss' })
export class RegisterPage extends AuthPageBase {
  protected readonly confirm = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  protected readonly form = new FormGroup({ email: this.email, password: this.password, confirm: this.confirm }, { validators: matchingPasswords });
  protected readonly passwordHint = PASSWORD_HINT;
  protected readonly errorMessage = GENERIC_AUTH_ERROR;
  protected readonly showConfirmation = signal(false);
  private readonly api = inject(AuthApi); private readonly router = inject(Router);

  protected toggleConfirmation(): void { this.showConfirmation.update((visible) => !visible); }

  protected submit(): void {
    if (this.state() === 'pending') return;
    if (this.markInvalid(this.form)) { this.focus(!this.email.valid ? 'register-email' : !this.password.valid ? 'register-password' : 'register-confirm'); return; }
    this.state.set('pending');
    this.api.register(this.email.value.trim(), this.password.value).subscribe({ next: () => this.accept(), error: () => this.accept() });
  }

  private accept(): void { this.state.set('accepted'); void this.router.navigateByUrl('/app/check-email'); }
}

function matchingPasswords(control: AbstractControl): { mismatch: true } | null {
  const form = control as FormGroup;
  return form.get('password')?.value === form.get('confirm')?.value ? null : { mismatch: true };
}
