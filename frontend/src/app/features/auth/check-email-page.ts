import { AfterViewInit, Component, ElementRef, ViewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({ selector: 'app-check-email-page', imports: [RouterLink], templateUrl: './check-email-page.html', styleUrl: './auth-page.scss' })
export class CheckEmailPage implements AfterViewInit {
  @ViewChild('heading') private readonly heading?: ElementRef<HTMLHeadingElement>;
  ngAfterViewInit(): void { this.heading?.nativeElement.focus(); }
}
