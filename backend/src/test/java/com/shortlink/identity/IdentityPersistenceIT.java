package com.shortlink.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.context.annotation.Import;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;
import com.shortlink.identity.application.EmailDelivery;

@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureMockMvc
@Import(JwtTestConfiguration.class)
class IdentityPersistenceIT {
    @Container static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine").asCompatibleSubstituteFor("postgres"))
            .withDatabaseName("shortlink").withUsername("shortlink").withPassword("shortlink").withStartupTimeout(Duration.ofMinutes(2));
    @DynamicPropertySource static void database(DynamicPropertyRegistry r) { r.add("spring.datasource.url",postgres::getJdbcUrl); r.add("spring.datasource.username",postgres::getUsername); r.add("spring.datasource.password",postgres::getPassword); }
    @LocalServerPort int port;
    @Autowired TestRestTemplate client;
    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc mvc;
    @MockBean EmailDelivery mail;

    @Test
    void registrationResendVerificationRecoveryAndResetUseSingleUseDatabaseActions() {
        String email=" Alice@Example.com ";
        ResponseEntity<Void> registered=post("/register",Map.of("email",email,"password","old-password-12"));
        assertThat(registered.getStatusCode()).isEqualTo(HttpStatus.ACCEPTED);
        assertThat(jdbc.queryForObject("SELECT email FROM users",String.class)).isEqualTo("alice@example.com");
        verify(mail).sendVerification(eq("alice@example.com"),anyString());
        reset(mail);
        post("/resend-verification",Map.of("email","ALICE@example.com"));
        ArgumentCaptor<String> verification=ArgumentCaptor.forClass(String.class); verify(mail).sendVerification(eq("alice@example.com"),verification.capture());
        assertThat(post("/verify",Map.of("token",verification.getValue())).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(jdbc.queryForObject("SELECT verified_at IS NOT NULL FROM users",Boolean.class)).isTrue();
        assertThat(post("/verify",Map.of("token",verification.getValue())).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        reset(mail); post("/recover",Map.of("email",email));
        ArgumentCaptor<String> resetToken=ArgumentCaptor.forClass(String.class); verify(mail).sendReset(eq("alice@example.com"),resetToken.capture());
        assertThat(post("/reset",Map.of("token",resetToken.getValue(),"password","new-password-12")).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(post("/reset",Map.of("token",resetToken.getValue(),"password","another-password")).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void duplicateRegistrationIsGenericAndCreatesNoSecondAccount() {
        String email = " Alice@Example.com ";
        assertThat(post("/register", Map.of("email", email, "password", "duplicate-password-12")).getStatusCode())
                .isEqualTo(HttpStatus.ACCEPTED);
        assertThat(post("/register", Map.of("email", "ALICE@example.com", "password", "duplicate-password-12")).getStatusCode())
                .isEqualTo(HttpStatus.ACCEPTED);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users WHERE email = 'alice@example.com'", Integer.class)).isEqualTo(1);
    }

    @Test
    void malformedLoginUsesGenericAuthenticationFailureWithTraceId() throws Exception {
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/auth/login").contentType("application/json")
                        .content("{\"email\":\"not-an-email\",\"password\":\"irrelevant-password\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.code").value("AUTHENTICATION_FAILED"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.traceId").isNotEmpty());
    }

    @Test
    void abuseDenialDoesNotChangeProtectedAccountTokenOrSessionState() throws Exception {
        String email = "abuse-" + System.nanoTime() + "@example.com";
        String password = "abuse-password-12";
        String ip = "10.0.0." + (System.nanoTime() % 200 + 1);
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/auth/register").with(r -> { r.setRemoteAddr(ip); return r; })
                        .contentType("application/json").content(json(Map.of("email", email, "password", password))))
                .andExpect(status().isAccepted());
        int usersBefore = jdbc.queryForObject("SELECT count(*) FROM users", Integer.class);
        int tokensBefore = jdbc.queryForObject("SELECT count(*) FROM auth_action_tokens", Integer.class);
        int sessionsBefore = jdbc.queryForObject("SELECT count(*) FROM refresh_sessions", Integer.class);
        for (int attempt = 0; attempt < 6; attempt++) {
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/auth/login").with(r -> { r.setRemoteAddr(ip); return r; })
                            .contentType("application/json").content(json(Map.of("email", email, "password", "wrong-password-12"))))
                    .andExpect(status().isUnauthorized());
        }
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users", Integer.class)).isEqualTo(usersBefore);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auth_action_tokens", Integer.class)).isEqualTo(tokensBefore);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM refresh_sessions", Integer.class)).isEqualTo(sessionsBefore);
    }

    @Test
    void expiredActionTokensRejectAndUnknownResendIsIndistinguishable() {
        String email = "expiry-" + System.nanoTime() + "@example.com";
        post("/register", Map.of("email", email, "password", "expiry-password-12"));
        ArgumentCaptor<String> token = ArgumentCaptor.forClass(String.class);
        verify(mail).sendVerification(eq(email), token.capture());
        jdbc.update("UPDATE auth_action_tokens SET expires_at = now() - interval '1 second' WHERE user_id = (SELECT id FROM users WHERE email = ?) AND purpose = 'VERIFY'", email);
        assertThat(post("/verify", Map.of("token", token.getValue())).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        reset(mail);
        assertThat(post("/resend-verification", Map.of("email", "unknown-" + System.nanoTime() + "@example.com")).getStatusCode())
                .isEqualTo(HttpStatus.ACCEPTED);
        verifyNoInteractions(mail);
    }

    private static String json(Object value) throws Exception { return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(value); }
    private ResponseEntity<Void> post(String path,Object body) { return client.postForEntity("http://localhost:"+port+"/api/v1/auth"+path,body,Void.class); }
}
