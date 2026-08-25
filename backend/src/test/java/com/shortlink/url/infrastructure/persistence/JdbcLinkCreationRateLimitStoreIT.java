package com.shortlink.url.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import com.shortlink.identity.JwtTestConfiguration;
import com.shortlink.url.application.LinkCreationRateLimitDecision;
import com.shortlink.url.application.LinkCreationRateLimitService;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

@Testcontainers
@SpringBootTest
@Import(JwtTestConfiguration.class)
class JdbcLinkCreationRateLimitStoreIT {
    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"))
            .withDatabaseName("shortlink").withUsername("shortlink").withPassword("shortlink")
            .withStartupTimeout(Duration.ofMinutes(2));

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("link-creation.rate-limit.anonymous.per-minute", () -> 1);
        registry.add("link-creation.rate-limit.anonymous.per-day", () -> 2);
        registry.add("link-creation.rate-limit.cleanup-batch-size", () -> 1);
    }

    @Autowired JdbcTemplate jdbc;
    @Autowired LinkCreationRateLimitService service;
    @Autowired TransactionTemplate transactions;

    @Test
    void fixedWindowRolloverCreatesAFreshCurrentBucket() {
        String ip = "198.51.100." + (10 + (int) (Math.random() * 100));
        assertThat(service.consume(null, ip).allowed()).isTrue();
        assertThat(jdbc.queryForObject("select count(*) from link_creation_rate_limit_buckets where subject_key=?", Integer.class, ip))
                .isZero();
        jdbc.update("update link_creation_rate_limit_buckets set window_start = current_timestamp - interval '2 minutes' "
                + "where ctid = (select ctid from link_creation_rate_limit_buckets "
                + "where subject_kind='EFFECTIVE_IP' and subject_key like 'v1:%' and window_kind='MINUTE' "
                + "order by last_seen_at desc limit 1)");

        assertThat(service.consume(null, ip).allowed()).isTrue();
        assertThat(jdbc.queryForObject("select count(*) from link_creation_rate_limit_buckets "
                + "where subject_kind='EFFECTIVE_IP' and subject_key like 'v1:%' and window_kind='MINUTE'", Integer.class))
                .isGreaterThanOrEqualTo(2);
    }

    @Test
    void concurrentRequestsConsumeAtMostOneAtomicMultiBucketAttempt() throws Exception {
        String ip = "203.0.113." + (10 + (int) (Math.random() * 100));
        CompletableFuture<LinkCreationRateLimitDecision> first = CompletableFuture.supplyAsync(() -> service.consume(null, ip));
        CompletableFuture<LinkCreationRateLimitDecision> second = CompletableFuture.supplyAsync(() -> service.consume(null, ip));

        LinkCreationRateLimitDecision a = get(first), b = get(second);
        assertThat(java.util.stream.Stream.of(a, b).filter(LinkCreationRateLimitDecision::allowed).count()).isEqualTo(1);
        String subjectKey = jdbc.queryForObject("select subject_key from link_creation_rate_limit_buckets "
                + "where subject_kind='EFFECTIVE_IP' and subject_key like 'v1:%' and window_kind='MINUTE' "
                + "and consumed > 0 order by last_seen_at desc limit 1", String.class);
        assertThat(jdbc.queryForObject("select consumed from link_creation_rate_limit_buckets "
                + "where subject_kind='EFFECTIVE_IP' and subject_key=? and window_kind='MINUTE'", Long.class, subjectKey))
                .isEqualTo(1L);
        assertThat(jdbc.queryForObject("select consumed from link_creation_rate_limit_buckets "
                + "where subject_kind='EFFECTIVE_IP' and subject_key=? and window_kind='DAY'", Long.class, subjectKey))
                .isEqualTo(1L);
    }

    @Test
    void consumptionCommitsWhenTheOuterTransactionRollsBack() {
        String ip = "192.0.2." + (10 + (int) (Math.random() * 100));
        transactions.executeWithoutResult(status -> {
            assertThat(service.consume(null, ip).allowed()).isTrue();
            status.setRollbackOnly();
        });

        assertThat(service.consume(null, ip).allowed()).isFalse();
    }

    @Test
    void cleanupIsBoundedAndLeavesRecentBuckets() {
        String oldKey = "v1:old-" + UUID.randomUUID();
        String activeKey = "v1:active-" + UUID.randomUUID();
        jdbc.update("insert into link_creation_rate_limit_buckets(subject_kind,subject_key,window_kind,window_start,consumed,last_seen_at) "
                + "values ('EFFECTIVE_IP', ?, 'MINUTE', current_timestamp, 0, current_timestamp - interval '49 hours'), "
                + "('EFFECTIVE_IP', ?, 'MINUTE', current_timestamp, 0, current_timestamp)", oldKey, activeKey);

        assertThat(service.cleanup()).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from link_creation_rate_limit_buckets where subject_key=?", Integer.class, oldKey))
                .isZero();
        assertThat(jdbc.queryForObject("select count(*) from link_creation_rate_limit_buckets where subject_key=?", Integer.class, activeKey))
                .isEqualTo(1);
    }

    private static LinkCreationRateLimitDecision get(CompletableFuture<LinkCreationRateLimitDecision> future)
            throws InterruptedException, ExecutionException {
        return future.get();
    }
}
