import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthApi } from './auth-api';
import { AuthPageBase } from './auth-page-base';
import { SessionStore } from './session-store';

@Component({ selector: 'app-login-page', imports: [CommonModule, ReactiveFormsModule, RouterLink], templateUrl: './login-page.html', styleUrl: './auth-page.scss' })
export class LoginPage extends AuthPageBase {
  protected readonly form = new FormGroup({ email: this.email, password: this.password });
  protected readonly errorMessage = 'Email or password was not recognized. You can request a new verification email.';
  private readonly api = inject(AuthApi); private readonly store = inject(SessionStore); private readonly router = inject(Router);

  protected submit(): void {
    if (this.state() === 'pending' || this.markInvalid(this.form)) return;
    this.state.set('pending');
    this.api.login(this.email.value, this.password.value).subscribe({
      next: () => { this.store.markActive(); void this.router.navigateByUrl('/'); },
      error: () => this.state.set('error'),
    });
  }
}
