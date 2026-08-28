import { Routes } from '@angular/router';
import { CreateLinkPage } from './features/create-link/create-link-page';
import { PrivacyPolicyPage } from './features/privacy/privacy-policy-page';
import { authenticatedGuard, forcedAnonymousGuard } from './features/auth/auth.guard';
import { CheckEmailPage } from './features/auth/check-email-page';
import { LoginPage } from './features/auth/login-page';
import { LogoutSessionPage } from './features/auth/logout-session-page';
import { RecoverPage } from './features/auth/recover-page';
import { RecoveryEmailSentPage } from './features/auth/recovery-email-sent-page';
import { RegisterPage } from './features/auth/register-page';
import { ResendVerificationPage } from './features/auth/resend-verification-page';
import { ResetPage } from './features/auth/reset-page';
import { VerifyPage } from './features/auth/verify-page';
import { UnknownApplicationPage } from './features/auth/unknown-application-page';

export const routes: Routes = [
  { path: '', component: CreateLinkPage },
  { path: 'dashboard', loadComponent: () => import('./features/owner-links/owner-links-page').then(({ OwnerLinksPage }) => OwnerLinksPage), canMatch: [authenticatedGuard] },
  { path: 'app', children: [
    { path: '', pathMatch: 'full', redirectTo: 'login' },
    { path: 'privacidad', component: PrivacyPolicyPage },
    { path: 'register', component: RegisterPage },
    { path: 'login', component: LoginPage },
    { path: 'logout', component: LogoutSessionPage },
    { path: 'check-email', component: CheckEmailPage },
    { path: 'verify', component: VerifyPage },
    { path: 'resend-verification', component: ResendVerificationPage },
    { path: 'recover', component: RecoverPage },
    { path: 'recovery-email-sent', component: RecoveryEmailSentPage },
    { path: 'reset', component: ResetPage },
    { path: '**', component: UnknownApplicationPage, canMatch: [forcedAnonymousGuard] },
  ] },
];
