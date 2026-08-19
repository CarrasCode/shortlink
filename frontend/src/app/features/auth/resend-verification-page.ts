import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthApi } from './auth-api';
import { AuthPageBase, GENERIC_AUTH_ERROR } from './auth-page-base';

@Component({ selector: 'app-resend-verification-page', imports: [CommonModule, ReactiveFormsModule, RouterLink], templateUrl: './resend-verification-page.html', styleUrl: './auth-page.scss' })
export class ResendVerificationPage extends AuthPageBase {
  protected readonly form = new FormGroup({ email: this.email });
  protected readonly errorMessage = GENERIC_AUTH_ERROR;
  private readonly api = inject(AuthApi); private readonly router = inject(Router);

  protected submit(): void {
    if (this.state() === 'pending') return;
    if (this.markInvalid(this.form)) { this.focus('resend-email'); return; }
    this.state.set('pending');
    this.api.resendVerification(this.email.value).subscribe({ next: () => this.accept(), error: () => this.accept() });
  }

  private accept(): void { this.state.set('accepted'); void this.router.navigateByUrl('/app/check-email'); }
}
