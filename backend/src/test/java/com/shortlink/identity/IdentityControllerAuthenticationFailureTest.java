package com.shortlink.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shortlink.identity.application.AuthenticationService;
import com.shortlink.identity.application.IdentityService;
import com.shortlink.identity.infrastructure.AuthCookie;
import com.shortlink.identity.infrastructure.IdentityController;
import jakarta.servlet.http.Cookie;
import java.time.Duration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class IdentityControllerAuthenticationFailureTest {
  private AuthenticationService authentication;
  private JwtProperties jwt;
  private MockMvc mvc;

  @BeforeEach
  void setUp() {
    authentication = mock(AuthenticationService.class);
    jwt = new JwtProperties("issuer", "audience", Duration.ofMinutes(15),
                            Duration.ofDays(7), true, "test", null, null);
    mvc = MockMvcBuilders
              .standaloneSetup(new IdentityController(
                  mock(IdentityService.class), authentication, jwt))
              .build();
  }

  @Test
  void refreshAuthenticationFailureExpiresAllSessionCookiesAndPreservesProblem()
      throws Exception {
    when(authentication.refresh("stale-refresh"))
        .thenThrow(new AuthenticationService.AuthenticationFailure());

    mvc.perform(post("/api/v1/auth/refresh")
                    .cookie(new Cookie("SL_REFRESH", "stale-refresh")))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.code").value("AUTHENTICATION_FAILED"))
        .andExpect(
            result
            -> assertThat(result.getResponse().getHeaders("Set-Cookie"))
                   .map(IdentityControllerAuthenticationFailureTest::
                            withoutExpires)
                   .containsExactly(
                       withoutExpires(
                           AuthCookie.clear("SL_ACCESS", jwt.secureCookies())
                               .toString()),
                       withoutExpires(
                           AuthCookie.clear("SL_REFRESH", jwt.secureCookies())
                               .toString()),
                       withoutExpires(
                           AuthCookie.clear("XSRF-TOKEN", jwt.secureCookies())
                               .toString())));
  }

  @Test
  void loginAuthenticationFailureDoesNotClearCookiesAndPreservesProblem()
      throws Exception {
    when(authentication.login("owner@example.com", "wrong-password",
                              "127.0.0.1"))
        .thenThrow(new AuthenticationService.AuthenticationFailure());

    mvc.perform(post("/api/v1/auth/login")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"owner@example.com\",\"password\":"
                             + "\"wrong-password\"}"))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.code").value("AUTHENTICATION_FAILED"))
        .andExpect(result
                   -> assertThat(result.getResponse().getHeaders("Set-Cookie"))
                          .isEmpty());
  }

  @Test
  void verifiedPasswordForUnverifiedAccountReturnsDistinctProblemCode()
      throws Exception {
    when(authentication.login("owner@example.com", "correct-password",
                              "127.0.0.1"))
        .thenThrow(new AuthenticationService.EmailVerificationRequired());

    mvc.perform(post("/api/v1/auth/login")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\":\"owner@example.com\",\"password\":"
                             + "\"correct-password\"}"))
        .andExpect(status().isUnauthorized())
        .andExpect(jsonPath("$.code").value("EMAIL_VERIFICATION_REQUIRED"))
        .andExpect(jsonPath("$.email").doesNotExist())
        .andExpect(result
                   -> assertThat(result.getResponse().getHeaders("Set-Cookie"))
                          .isEmpty());
  }

  private static String withoutExpires(String header) {
    return header.replaceFirst("Expires=[^;]+; ", "");
  }
}
