import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, ViewChild, inject, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { NotificationStore } from '../../shared/notifications/notification-store';
import { AuthApi } from './auth-api';
import { AuthPageBase, PASSWORD_HINT } from './auth-page-base';
import { PasswordToggle } from './password-toggle';

@Component({ selector: 'app-reset-page', imports: [CommonModule, ReactiveFormsModule, RouterLink, PasswordToggle], templateUrl: './reset-page.html', styleUrl: './auth-page.scss' })
export class ResetPage extends AuthPageBase implements AfterViewInit {
  @ViewChild('heading') private readonly heading?: ElementRef<HTMLHeadingElement>;
  protected readonly token = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  protected readonly confirm = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  protected readonly form = new FormGroup({ token: this.token, password: this.password, confirm: this.confirm }, { validators: matchingPasswords });
  protected readonly passwordHint = PASSWORD_HINT;
  protected readonly showConfirmation = signal(false);
  private readonly api = inject(AuthApi);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationStore);

  ngAfterViewInit(): void { this.heading?.nativeElement.focus(); }

  protected submit(): void {
    if (this.state() === 'pending') return;
    if (this.markInvalid(this.form)) {
      this.focus(!this.token.valid ? 'reset-token' : !this.password.valid ? 'reset-password' : 'reset-confirm');
      return;
    }
    this.state.set('pending');
    this.api.reset(this.token.value.trim(), this.password.value).subscribe({
      next: () => this.accept(),
      error: () => { this.state.set('error'); this.focus('reset-error'); },
    });
  }

  private accept(): void {
    this.state.set('accepted');
    this.notifications.success('Contraseña actualizada. Ya puedes iniciar sesión.');
    void this.router.navigateByUrl('/app/login');
  }
}

function matchingPasswords(control: AbstractControl): { mismatch: true } | null {
  const form = control as FormGroup;
  return form.get('password')?.value === form.get('confirm')?.value ? null : { mismatch: true };
}
