import { CommonModule } from '@angular/common';
import { AfterViewInit, Component, ElementRef, ViewChild, inject } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthApi } from './auth-api';
import { AuthPageBase } from './auth-page-base';

@Component({ selector: 'app-recover-page', imports: [CommonModule, ReactiveFormsModule, RouterLink], templateUrl: './recover-page.html', styleUrl: './auth-page.scss' })
export class RecoverPage extends AuthPageBase implements AfterViewInit {
  @ViewChild('heading') private readonly heading?: ElementRef<HTMLHeadingElement>;
  protected readonly form = new FormGroup({ email: this.email });
  private readonly api = inject(AuthApi);
  private readonly router = inject(Router);

  ngAfterViewInit(): void { this.heading?.nativeElement.focus(); }

  protected submit(): void {
    if (this.state() === 'pending') return;
    if (this.markInvalid(this.form)) { this.focus('recover-email'); return; }
    this.state.set('pending');
    this.api.recover(this.email.value).subscribe({ next: () => this.accept(), error: () => this.accept() });
  }

  private accept(): void { this.state.set('accepted'); void this.router.navigateByUrl('/app/recovery-email-sent'); }
}
