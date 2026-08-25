package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.blankOrNullString;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.shortlink.identity.application.EmailDelivery;
import jakarta.servlet.http.Cookie;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

@Testcontainers
@SpringBootTest(properties = {"link-creation.rate-limit.anonymous.per-minute=100",
        "link-creation.rate-limit.anonymous.per-day=100"})
@AutoConfigureMockMvc
@Import(com.shortlink.identity.JwtTestConfiguration.class)
class OwnershipPersistenceIT {
    @Container static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"))
            .withDatabaseName("shortlink").withUsername("shortlink").withPassword("shortlink")
            .withStartupTimeout(Duration.ofMinutes(2));
    @DynamicPropertySource static void database(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", postgres::getJdbcUrl);
        r.add("spring.datasource.username", postgres::getUsername);
        r.add("spring.datasource.password", postgres::getPassword);
    }
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @MockBean EmailDelivery mail;

    @org.junit.jupiter.api.BeforeEach void resetRateLimitState() {
        jdbc.update("delete from link_creation_rate_limit_buckets");
    }

    @Test
    void anonymousAndVerifiedCreationPersistNullableAndCallerOwners() throws Exception {
        String anonymous = "https://example.com/anonymous-" + System.nanoTime();
        MvcResult anonymousResult = create(anonymous).andExpect(status().isCreated()).andReturn();
        assertThat(jdbc.queryForObject("select owner_id from short_links where destination = ?", java.util.UUID.class, anonymous)).isNull();
        mvc.perform(post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("destination", "https://example.com/rejected-alias", "alias", "No-Owner"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("ALIAS_AUTHENTICATION_REQUIRED"));

        String email = "owner-" + System.nanoTime() + "@example.com";
        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("email", email, "password", "owner-password-12"))))
                .andExpect(status().isAccepted());
        ArgumentCaptor<String> token = ArgumentCaptor.forClass(String.class);
        verify(mail).sendVerification(eq(email), token.capture());
        mvc.perform(post("/api/v1/auth/verify").contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("token", token.getValue())))).andExpect(status().isNoContent());
        MvcResult login = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("email", email, "password", "owner-password-12"))))
                .andExpect(status().isNoContent()).andReturn();
        Cookie access = login.getResponse().getCookie("SL_ACCESS");
        Cookie csrf = login.getResponse().getCookie("XSRF-TOKEN");
        String owned = "https://example.com/owned-" + System.nanoTime();
        create(owned, access, csrf).andExpect(status().isCreated());
        java.util.UUID owner = jdbc.queryForObject("select id from users where email = ?", java.util.UUID.class, email);
        assertThat(jdbc.queryForObject("select owner_id from short_links where destination = ?", java.util.UUID.class, owned)).isEqualTo(owner);
        String aliased = "https://example.com/aliased-" + System.nanoTime();
        createAlias(aliased, "Owner-Story", access, csrf)
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.alias").value("Owner-Story"))
                .andExpect(jsonPath("$.publicUrl").value("https://shortlink.local/r/Owner-Story"));
        assertThat(jdbc.queryForObject("select owner_id from short_links where alias_canonical='owner-story'", UUID.class))
                .isEqualTo(owner);

        MvcResult repeatedA = create("https://example.com/repeated").andExpect(status().isCreated()).andReturn();
        MvcResult repeatedB = create("https://example.com/repeated").andExpect(status().isCreated()).andReturn();
        String codeA = new ObjectMapper().readTree(repeatedA.getResponse().getContentAsString()).get("code").asText();
        String codeB = new ObjectMapper().readTree(repeatedB.getResponse().getContentAsString()).get("code").asText();
        assertThat(codeA).isNotEqualTo(codeB);
        String anonymousCode = new ObjectMapper().readTree(anonymousResult.getResponse().getContentAsString()).get("code").asText();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/" + anonymousCode))
                .andExpect(status().isFound()).andExpect(header().string("Location", anonymous));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/" + anonymousCode).cookie(access))
                .andExpect(status().isFound()).andExpect(header().string("Location", anonymous));
    }

    @Test
    void historicalAnonymousLinkCannotBeClaimedOrManaged() throws Exception {
        String destination = "https://example.com/historical-" + System.nanoTime();
        MvcResult created = create(destination).andExpect(status().isCreated()).andReturn();
        String code = new ObjectMapper().readTree(created.getResponse().getContentAsString()).get("code").asText();
        mvc.perform(post("/api/v1/links/" + code + "/claim").contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("ownerId", UUID.randomUUID().toString()))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"))
                .andExpect(jsonPath("$.traceId", not(blankOrNullString())));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1/links/" + code))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("AUTHENTICATION_REQUIRED"))
                .andExpect(jsonPath("$.traceId", not(blankOrNullString())));
        assertThat(jdbc.queryForObject("select owner_id from short_links where code = ?", UUID.class, code)).isNull();
    }

    @Test
    void authenticatedHistoricalManagementIsNonDisclosingAndLeavesOwnerNull() throws Exception {
        String destination = "https://example.com/historical-managed-" + System.nanoTime();
        String code = new ObjectMapper().readTree(create(destination).andExpect(status().isCreated()).andReturn()
                .getResponse().getContentAsString()).get("code").asText();
        String email = "historical-owner-" + System.nanoTime() + "@example.com";
        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("email", email, "password", "owner-password-12"))))
                .andExpect(status().isAccepted());
        ArgumentCaptor<String> token = ArgumentCaptor.forClass(String.class);
        verify(mail).sendVerification(eq(email), token.capture());
        mvc.perform(post("/api/v1/auth/verify").contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("token", token.getValue())))).andExpect(status().isNoContent());
        MvcResult login = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("email", email, "password", "owner-password-12"))))
                .andExpect(status().isNoContent()).andReturn();
        Cookie access = login.getResponse().getCookie("SL_ACCESS");
        Cookie csrf = login.getResponse().getCookie("XSRF-TOKEN");
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/v1/me/links/" + code)
                        .cookie(access, csrf).header("X-XSRF-TOKEN", csrf.getValue()))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RESOURCE_NOT_FOUND"));
        assertThat(jdbc.queryForObject("select owner_id from short_links where code = ?", UUID.class, code)).isNull();
    }

    @Test
    void invalidAccessCannotDowngradeToAnonymous() throws Exception {
        String destination = "https://example.com/reject-" + System.nanoTime();
        create(destination, new Cookie("SL_ACCESS", "invalid")).andExpect(status().isForbidden());
        assertThat(jdbc.queryForObject("select count(*) from short_links where destination = ?", Integer.class, destination)).isZero();
    }

    @Test
    void ownerForeignKeyRejectsLinksForUnknownUsers() {
        Instant created = Instant.now();

        assertThatThrownBy(() -> jdbc.update("""
                insert into short_links (id, code, destination, status, created_at, expires_at, owner_id)
                values (?, ?, ?, 'ACTIVE', ?, ?, ?)
                """, UUID.randomUUID(), "fkproof", "https://example.com/fk-proof",
                java.sql.Timestamp.from(created), java.sql.Timestamp.from(created.plus(Duration.ofHours(1))), UUID.randomUUID()))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    private org.springframework.test.web.servlet.ResultActions create(String destination, Cookie... cookies) throws Exception {
        var request = post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                .content(json(Map.of("destination", destination)));
        if (cookies.length > 0) request.cookie(cookies);
        for (Cookie cookie : cookies) if ("XSRF-TOKEN".equals(cookie.getName())) request.header("X-XSRF-TOKEN", cookie.getValue());
        return mvc.perform(request);
    }
    private org.springframework.test.web.servlet.ResultActions createAlias(String destination, String alias, Cookie... cookies) throws Exception {
        var request = post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                .content(json(Map.of("destination", destination, "alias", alias)));
        if (cookies.length > 0) request.cookie(cookies);
        for (Cookie cookie : cookies) if ("XSRF-TOKEN".equals(cookie.getName())) request.header("X-XSRF-TOKEN", cookie.getValue());
        return mvc.perform(request);
    }
    private static String json(Object value) throws Exception { return new ObjectMapper().writeValueAsString(value); }
}
