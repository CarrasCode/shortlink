import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthApi } from './auth-api';
import { AuthPageBase } from './auth-page-base';

@Component({ selector: 'app-verify-page', imports: [CommonModule, ReactiveFormsModule, RouterLink], templateUrl: './verify-page.html', styleUrl: './auth-page.scss' })
export class VerifyPage extends AuthPageBase {
  protected readonly token = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  protected readonly form = new FormGroup({ token: this.token });
  protected readonly errorMessage = 'We could not complete that action. Please try again.';
  private readonly api = inject(AuthApi); private readonly router = inject(Router);

  protected submit(): void {
    if (this.state() === 'pending') return;
    if (this.markInvalid(this.form)) { this.focus('verification-token'); return; }
    this.state.set('pending');
    this.api.verify(this.token.value.trim()).subscribe({
      next: () => void this.router.navigateByUrl('/app/login'),
      error: () => { this.state.set('error'); this.focus('verify-error'); },
    });
  }
}
