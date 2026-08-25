import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, inject, ViewChild } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthApi } from './auth-api';
import { AuthFailure } from './auth.models';
import { AuthPageBase } from './auth-page-base';
import { PasswordToggle } from './password-toggle';
import { SessionStore } from './session-store';

@Component({ selector: 'app-login-page', imports: [CommonModule, ReactiveFormsModule, RouterLink, PasswordToggle], templateUrl: './login-page.html', styleUrl: './auth-page.scss' })
export class LoginPage extends AuthPageBase implements AfterViewInit {
  @ViewChild('heading') private readonly heading?: ElementRef<HTMLHeadingElement>;
  protected readonly form = new FormGroup({ email: this.email, password: this.password });
  protected readonly errorMessage = 'El correo o la contraseña no son correctos.';
  private readonly api = inject(AuthApi); private readonly store = inject(SessionStore); private readonly router = inject(Router);

  ngAfterViewInit(): void { this.heading?.nativeElement.focus(); }

  protected submit(): void {
    if (this.state() === 'pending') return;
    if (this.markInvalid(this.form)) { this.focus(!this.email.valid ? 'login-email' : 'login-password'); return; }
    this.state.set('pending');
    this.api.login(this.email.value, this.password.value).subscribe({
      next: () => { this.store.markActive(); void this.router.navigateByUrl('/'); },
      error: (failure: AuthFailure) => {
        if (failure.kind === 'verification-required') {
          void this.router.navigateByUrl('/app/verify');
          return;
        }
        this.state.set('error'); this.focus('login-error');
      },
    });
  }
}
