import { AfterViewInit, Component, ElementRef, ViewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({ selector: 'app-recovery-email-sent-page', imports: [RouterLink], templateUrl: './recovery-email-sent-page.html', styleUrl: './auth-page.scss' })
export class RecoveryEmailSentPage implements AfterViewInit {
  @ViewChild('heading') private readonly heading?: ElementRef<HTMLHeadingElement>;
  ngAfterViewInit(): void { this.heading?.nativeElement.focus(); }
}
