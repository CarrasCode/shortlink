import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthApi } from './auth-api';
import { SessionStore } from './session-store';

@Component({ selector: 'app-login-page', imports: [FormsModule, RouterLink], templateUrl: './login-page.html', styleUrl: './auth-page.scss' })
export class LoginPage {
  protected email = ''; protected password = ''; protected readonly error = signal(false);
  private readonly api = inject(AuthApi); private readonly store = inject(SessionStore); private readonly router = inject(Router);
  protected submit(): void {
    this.api.login(this.email, this.password).subscribe({ next: () => { this.store.markActive(); void this.router.navigateByUrl('/'); }, error: () => this.error.set(true) });
  }
}
