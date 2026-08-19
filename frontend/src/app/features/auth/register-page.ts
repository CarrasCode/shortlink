import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthApi } from './auth-api';

@Component({ selector: 'app-register-page', imports: [FormsModule, RouterLink], templateUrl: './register-page.html', styleUrl: './auth-page.scss' })
export class RegisterPage {
  protected email = ''; protected password = ''; protected confirmation = ''; protected readonly invalid = signal(false);
  private readonly api = inject(AuthApi); private readonly router = inject(Router);
  protected submit(): void {
    if (this.password.length < 12 || this.password !== this.confirmation) { this.invalid.set(true); return; }
    this.api.register(this.email, this.password).subscribe({ next: () => this.go(), error: () => this.go() });
  }
  private go(): void { void this.router.navigateByUrl('/app/check-email'); }
}
