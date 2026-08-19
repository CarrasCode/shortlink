import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthApi } from './auth-api';

@Component({ selector: 'app-resend-verification-page', imports: [FormsModule, RouterLink], templateUrl: './resend-verification-page.html', styleUrl: './auth-page.scss' })
export class ResendVerificationPage {
  protected email = ''; private readonly api = inject(AuthApi); private readonly router = inject(Router);
  protected submit(): void { this.api.resendVerification(this.email).subscribe({ next: () => this.go(), error: () => this.go() }); }
  private go(): void { void this.router.navigateByUrl('/app/check-email'); }
}
