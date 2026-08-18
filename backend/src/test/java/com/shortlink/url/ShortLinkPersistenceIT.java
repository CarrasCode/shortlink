package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThat;

import com.shortlink.url.application.CreateLinkService;
import com.shortlink.url.domain.ShortLink;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

@Testcontainers
@SpringBootTest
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
    @Autowired JdbcTemplate jdbc;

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
}
