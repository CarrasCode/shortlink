package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThat;

import com.shortlink.url.application.CreateLinkService;
import com.shortlink.url.application.ExpirationPolicy;
import com.shortlink.url.application.LinkNotFoundException;
import com.shortlink.url.application.ResolveLinkService;
import com.shortlink.url.domain.ShortLink;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.shortlink.url.infrastructure.http.CreateLinkRequest;
import com.shortlink.url.infrastructure.persistence.JpaShortLinkStore;
import com.shortlink.url.application.CodeCollision;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;
import org.springframework.context.annotation.Import;
import com.shortlink.identity.JwtTestConfiguration;

@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
@Import(JwtTestConfiguration.class)
class ShortLinkPersistenceIT {
    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"))
            .withDatabaseName("shortlink").withUsername("shortlink").withPassword("shortlink")
            .withStartupTimeout(Duration.ofMinutes(2));

    @DynamicPropertySource
    static void databaseProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired CreateLinkService service;
    @Autowired ResolveLinkService resolver;
    @Autowired JpaShortLinkStore store;
    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc mvc;

    @AfterAll
    static void stopContainer() {
        if (postgres.isRunning()) postgres.stop();
    }

    @Test
    void flywayV2AndJpaRoundTripAreAuthoritative() {
        ShortLink link = service.create("https://example.com/persistence-" + UUID.randomUUID());

        assertThat(jdbc.queryForObject("select count(*) from short_links where code = ?", Integer.class, link.code()))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("select conname from pg_constraint where conname = 'uk_short_links_code'",
                String.class)).isEqualTo("uk_short_links_code");
        assertThat(jdbc.queryForObject("select count(*) from flyway_schema_history where version in ('1', '2')",
                Integer.class)).isEqualTo(2);
    }

    @Test
    void repeatedDestinationsPersistIndependentCodesAndRealGeneratorIsCaseSensitive() throws Exception {
        String destination = "https://example.com/repeated";
        ShortLink first = service.create(destination);
        ShortLink second = service.create(destination);

        assertThat(second.code()).isNotEqualTo(first.code());
        assertThat(jdbc.queryForObject("select count(*) from short_links where destination = ?", Integer.class,
                destination)).isEqualTo(2);
        String altered = first.code().substring(0, 1).toLowerCase() + first.code().substring(1);
        if (altered.equals(first.code())) altered = first.code().substring(0, 1).toUpperCase()
                + first.code().substring(1);
        String finalAltered = altered;
        if (!finalAltered.equals(first.code())) {
            assertThatThrownBy(() -> resolver.resolve(finalAltered)).isInstanceOf(LinkNotFoundException.class);
        }
        assertThat(resolver.resolve(first.code()).code()).isEqualTo(first.code());
    }

    @Test
    void realHttpCreationReachesPostgresql() throws Exception {
        ObjectMapper mapper = new ObjectMapper().findAndRegisterModules();
        String destination = "https://example.com/http-" + UUID.randomUUID();
        mvc.perform(post("/api/v1/links").contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new CreateLinkRequest(destination))))
                .andExpect(status().isCreated());
        assertThat(jdbc.queryForObject("select count(*) from short_links where destination = ?", Integer.class,
                destination)).isEqualTo(1);
    }

    @Test
    void duplicateConstraintRollsBackIsolatedInsert() {
        ShortLink existing = service.create("https://example.com/rollback-" + UUID.randomUUID());
        ShortLink duplicate = new ShortLink(UUID.randomUUID(), existing.code(), existing.destination(),
                existing.status(), existing.createdAt(), existing.expiresAt());

        assertThatThrownBy(() -> store.insert(duplicate)).isInstanceOf(CodeCollision.class);
        assertThat(jdbc.queryForObject("select count(*) from short_links where code = ?", Integer.class,
                existing.code())).isEqualTo(1);
    }

    @Test
    void persistedExpiredLinkResolvesPubliclyAsGone() throws Exception {
        String code = "Expired1";
        Instant created = Instant.parse("2026-01-01T00:00:00Z");
        jdbc.update("insert into short_links(id,code,destination,status,created_at,expires_at,owner_id) values(?,?,?,'ACTIVE',?,?,null)",
                UUID.randomUUID(), code, "https://example.com/expired", java.sql.Timestamp.from(created),
                java.sql.Timestamp.from(created.plus(Duration.ofHours(1))));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/" + code))
                .andExpect(status().isGone()).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.code").value("LINK_EXPIRED"));
    }

    @Test
    void migrationAndJpaRoundTripPreservePermanentLinks() {
        UUID owner = UUID.randomUUID();
        jdbc.update("insert into users(id,email,password_hash,created_at,verified_at) values(?,?,?,?,?)",
                owner, owner + "@example.com", "hash", java.sql.Timestamp.from(Instant.now()),
                java.sql.Timestamp.from(Instant.now()));
        ShortLink permanent = service.create("https://example.com/permanent-" + UUID.randomUUID(),
                owner, null, ExpirationPolicy.NEVER);

        assertThat(permanent.expiresAt()).isNull();
        assertThat(store.findByCode(permanent.code()).orElseThrow().expiresAt()).isNull();
        assertThat(resolver.resolve(permanent.code()).code()).isEqualTo(permanent.code());
        assertThat(jdbc.queryForObject("select expires_at from short_links where code = ?",
                java.sql.Timestamp.class, permanent.code())).isNull();
        assertThat(jdbc.queryForObject("select count(*) from flyway_schema_history where version = '11'",
                Integer.class)).isEqualTo(1);
        assertThatThrownBy(() -> jdbc.update(
                "insert into short_links(id,code,destination,status,created_at,expires_at) values(?,?,?,'ACTIVE',?,?)",
                UUID.randomUUID(), "BadDate1", "https://example.com", java.sql.Timestamp.from(Instant.now()),
                java.sql.Timestamp.from(Instant.now().minusSeconds(1))))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }
}
