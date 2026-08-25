package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shortlink.identity.JwtTestConfiguration;
import com.shortlink.reputation.application.ReviewJobEnqueuer;
import com.shortlink.url.application.CreateLinkService;
import com.shortlink.url.domain.ShortLink;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
@Import(JwtTestConfiguration.class)
class CreateLinkAtomicityIT {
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
    @Autowired JdbcTemplate jdbc;
    @SpyBean ReviewJobEnqueuer enqueuer;

    @AfterAll
    static void stopContainer() {
        if (postgres.isRunning()) postgres.stop();
    }

    @Test
    void anonymousAndAuthenticatedCreationEachPersistExactlyOneInitialJob() {
        ShortLink anonymous = service.create("https://example.com/anonymous-" + UUID.randomUUID());
        UUID owner = UUID.randomUUID();
        jdbc.update("insert into users(id, email, password_hash, created_at) values (?, ?, ?, CURRENT_TIMESTAMP)",
                owner, owner + "@example.com", "test-password-hash");
        ShortLink authenticated = service.create("https://example.com/authenticated-" + UUID.randomUUID(), owner);

        assertThat(jdbc.queryForObject("select count(*) from url_reputation_reviews where link_id in (?, ?)",
                Integer.class, anonymous.id(), authenticated.id())).isEqualTo(2);
        assertThat(jdbc.queryForObject("select count(*) from url_reputation_review_jobs where link_id in (?, ?)",
                Integer.class, anonymous.id(), authenticated.id())).isEqualTo(2);
        assertThat(jdbc.queryForObject("select count(*) from url_reputation_review_jobs where link_id in (?, ?) and kind = 'INITIAL' and generation = 1",
                Integer.class, anonymous.id(), authenticated.id())).isEqualTo(2);
    }

    @Test
    void historicalLinkIsNotBackfilled() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into short_links(id, code, destination, status, created_at, expires_at, owner_id) values (?, ?, ?, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP + interval '1 day', null)",
                id, "OldLink1", "https://example.com/historical");

        assertThat(jdbc.queryForObject("select count(*) from url_reputation_review_jobs where link_id = ?", Integer.class, id))
                .isZero();
        assertThat(jdbc.queryForObject("select count(*) from url_reputation_reviews where link_id = ?", Integer.class, id))
                .isZero();
    }

    @Test
    void linkAndJobRollBackTogetherWhenEnqueueFails() {
        org.mockito.Mockito.doThrow(new IllegalStateException("enqueue failed"))
                .when(enqueuer).enqueueInitial(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.anyString());
        String destination = "https://example.com/atomic-failure-" + UUID.randomUUID();

        assertThatThrownBy(() -> service.create(destination)).isInstanceOf(RuntimeException.class);

        assertThat(jdbc.queryForObject("select count(*) from short_links where destination = ?", Integer.class, destination))
                .isZero();
        assertThat(jdbc.queryForObject("select count(*) from url_reputation_review_jobs where link_id not in (select id from short_links)", Integer.class))
                .isZero();
    }
}
