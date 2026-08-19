import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthApi } from './auth-api';

@Component({ selector: 'app-verify-page', imports: [FormsModule, RouterLink], templateUrl: './verify-page.html', styleUrl: './auth-page.scss' })
export class VerifyPage {
  protected token = ''; private readonly api = inject(AuthApi); private readonly router = inject(Router);
  protected submit(): void { this.api.verify(this.token.trim()).subscribe({ next: () => void this.router.navigateByUrl('/app/login') }); }
}
