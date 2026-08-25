package com.shortlink.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.shortlink.identity.application.AuthenticationService;
import com.shortlink.identity.infrastructure.IdentityRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

class AuthenticationServiceTest {
  private static final Clock CLOCK =
      Clock.fixed(Instant.parse("2026-08-25T12:00:00Z"), ZoneOffset.UTC);
  private static final String EMAIL = "owner@example.com";
  private static final String PASSWORD = "correct-password";

  private IdentityRepository repository;
  private PasswordEncoder encoder;
  private AuthenticationService service;

  @BeforeEach
  void setUp() {
    repository = mock(IdentityRepository.class);
    encoder = mock(PasswordEncoder.class);
    when(repository.abuseAllowed(anyString(), any(), anyInt(), any(Duration.class)))
        .thenReturn(true);
    service = new AuthenticationService(
        repository,
        encoder,
        JwtTokenService.testInstance(CLOCK),
        CLOCK,
        new AbuseProperties(5, Duration.ofMinutes(1)));
  }

  @Test
  void unknownEmailHasGenericAuthenticationFailure() {
    assertThatThrownBy(() -> service.login(EMAIL, PASSWORD, "127.0.0.1"))
        .isExactlyInstanceOf(AuthenticationService.AuthenticationFailure.class);

    verify(encoder, never()).matches(any(), anyString());
  }

  @Test
  void wrongPasswordForUnverifiedAccountHasGenericAuthenticationFailure() {
    credentials(false);
    when(encoder.matches("wrong-password", "password-hash")).thenReturn(false);

    assertThatThrownBy(() -> service.login(EMAIL, "wrong-password", "127.0.0.1"))
        .isExactlyInstanceOf(AuthenticationService.AuthenticationFailure.class);
  }

  @Test
  void correctPasswordForUnverifiedAccountRequiresEmailVerification() {
    credentials(false);
    when(encoder.matches(PASSWORD, "password-hash")).thenReturn(true);

    assertThatThrownBy(() -> service.login(EMAIL, PASSWORD, "127.0.0.1"))
        .isExactlyInstanceOf(AuthenticationService.EmailVerificationRequired.class);
  }

  @Test
  void verifiedAccountWithValidPasswordStillLogsIn() {
    credentials(true);
    when(encoder.matches(PASSWORD, "password-hash")).thenReturn(true);

    assertThat(service.login(EMAIL, PASSWORD, "127.0.0.1")).isNotNull();
    verify(repository).createSession(any(UUID.class), any(UUID.class), anyString(), any(Instant.class));
  }

  private void credentials(boolean verified) {
    when(repository.credentials(EMAIL))
        .thenReturn(new IdentityRepository.UserCredentials(
            UUID.fromString("11111111-1111-1111-1111-111111111111"),
            "password-hash",
            verified,
            0));
  }
}
