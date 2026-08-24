package com.shortlink.analytics;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import com.shortlink.identity.JwtTestConfiguration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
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
@Import(JwtTestConfiguration.class)
class JdbcAnalyticsAggregateStoreIT {
    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"))
            .withDatabaseName("shortlink").withUsername("shortlink").withPassword("shortlink")
            .withStartupTimeout(Duration.ofMinutes(2));

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired JdbcAnalyticsAggregateStore store;

    @Test
    void verifiedOwnerHistorySurvivesLogicalDeletionAndPurgeDoesNotTouchLifetime() {
        UUID owner = UUID.randomUUID(), link = UUID.randomUUID();
        Instant observed = Instant.parse("2026-01-10T23:30:00Z");
        addUser(owner, observed); addLink(link, owner, observed);
        AnalyticsObservation observation = new AnalyticsObservation(link, owner, observed, "ZZ",
                AnalyticsObservation.BOT_IDENTIFIED);

        assertThat(store.record(observation)).isTrue();
        jdbc.update("update short_links set deleted_at=?, restore_until=? where id=?",
                java.sql.Timestamp.from(observed), java.sql.Timestamp.from(observed.plus(Duration.ofDays(30))), link);
        assertThat(store.record(new AnalyticsObservation(link, owner, observed.plusSeconds(1), "ZZ",
                AnalyticsObservation.BOT_IDENTIFIED))).isTrue();
        assertThat(store.purgeBefore(LocalDate.of(2026, 1, 10))).isEqualTo(0);
        assertThat(store.lifetimeTotal(link)).isEqualTo(2L);
    }

    @Test
    void concurrentUpsertsAccumulateWithoutLostUpdates() throws Exception {
        UUID owner = UUID.randomUUID(), link = UUID.randomUUID();
        Instant observed = Instant.parse("2026-01-10T12:00:00Z");
        addUser(owner, observed); addLink(link, owner, observed);
        var first = java.util.concurrent.CompletableFuture.runAsync(() -> store.record(obs(link, owner, observed)));
        var second = java.util.concurrent.CompletableFuture.runAsync(() -> store.record(obs(link, owner, observed)));
        first.join(); second.join();
        assertThat(jdbc.queryForObject("select total_count from link_analytics_lifetime where link_id=?", Long.class, link))
                .isEqualTo(2L);
    }

    @Test
    void ownerReadAggregatesOnlyTheVerifiedOwnersLinksIncludingDeletedHistory() {
        UUID owner = UUID.randomUUID(), foreignOwner = UUID.randomUUID(), unverifiedOwner = UUID.randomUUID();
        UUID first = UUID.randomUUID(), deleted = UUID.randomUUID(), foreign = UUID.randomUUID();
        UUID unowned = UUID.randomUUID(), unverified = UUID.randomUUID();
        Instant observed = Instant.parse("2026-01-10T12:00:00Z");
        addUser(owner, observed); addUser(foreignOwner, observed);
        addUnverifiedUser(unverifiedOwner, observed);
        addLink(first, owner, observed); addLink(deleted, owner, observed); addLink(foreign, foreignOwner, observed);
        addLink(unowned, null, observed); addLink(unverified, unverifiedOwner, observed);
        store.record(obs(first, owner, observed));
        store.record(obs(deleted, owner, observed));
        store.record(obs(foreign, foreignOwner, observed));
        assertThat(store.record(obs(unowned, owner, observed))).isFalse();
        assertThat(store.record(obs(unverified, unverifiedOwner, observed))).isFalse();
        jdbc.update("update short_links set deleted_at=?, restore_until=? where id=?",
                java.sql.Timestamp.from(observed), java.sql.Timestamp.from(observed.plus(Duration.ofDays(30))), deleted);

        AnalyticsReadSnapshot result = store.readOwner(owner, LocalDate.of(2026, 1, 1),
                LocalDate.of(2026, 1, 31));

        assertThat(result.lifetimeTotal()).isEqualTo(2);
        assertThat(result.daily()).singleElement().satisfies(row -> {
            assertThat(row.count()).isEqualTo(2);
            assertThat(row.countryCode()).isEqualTo("US");
        });
    }

    private AnalyticsObservation obs(UUID link, UUID owner, Instant at) {
        return new AnalyticsObservation(link, owner, at, "US", AnalyticsObservation.NOT_IDENTIFIED_AS_BOT);
    }
    private void addUser(UUID id, Instant at) {
        jdbc.update("insert into users(id,email,password_hash,created_at,verified_at) values(?,?,?, ?,?)",
                id, id + "@example.test", "hash", java.sql.Timestamp.from(at), java.sql.Timestamp.from(at));
    }
    private void addUnverifiedUser(UUID id, Instant at) {
        jdbc.update("insert into users(id,email,password_hash,created_at) values(?,?,?,?)",
                id, id + "@example.test", "hash", java.sql.Timestamp.from(at));
    }
    private void addLink(UUID id, UUID owner, Instant at) {
        jdbc.update("insert into short_links(id,code,destination,status,created_at,expires_at,owner_id) values(?,?,?,'ACTIVE',?,?,?)",
                id, UUID.randomUUID().toString().substring(0, 8), "https://example.test", java.sql.Timestamp.from(at),
                java.sql.Timestamp.from(at.plus(Duration.ofDays(1))), owner);
    }
}
