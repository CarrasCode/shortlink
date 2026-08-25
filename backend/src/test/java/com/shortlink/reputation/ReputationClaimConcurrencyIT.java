package com.shortlink.reputation;

import static org.assertj.core.api.Assertions.assertThat;

import com.shortlink.identity.JwtTestConfiguration;
import com.shortlink.reputation.application.ReviewJobStore;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.BeforeEach;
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

@SpringBootTest
@Testcontainers
@Import(JwtTestConfiguration.class)
class ReputationClaimConcurrencyIT {
    @Container static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));
    @DynamicPropertySource static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url",postgres::getJdbcUrl);
        registry.add("spring.datasource.username",postgres::getUsername);
        registry.add("spring.datasource.password",postgres::getPassword);
    }
    @Autowired ReviewJobStore store;
    @Autowired JdbcTemplate jdbc;

    @BeforeEach void clean() {
        jdbc.update("delete from url_reputation_review_attempts"); jdbc.update("delete from url_reputation_review_jobs");
        jdbc.update("delete from url_reputation_reviews"); jdbc.update("delete from short_link_identifier_reservations"); jdbc.update("delete from short_links");
    }

    @Test void concurrentProxiedClaimsCannotExceedAttemptFiveOrDoubleClaim() throws Exception {
        assertThat(org.springframework.aop.support.AopUtils.isAopProxy(store)).isTrue();
        Instant now=Instant.parse("2026-01-01T00:00:00Z"); UUID link=UUID.randomUUID(),job=UUID.randomUUID();
        jdbc.update("insert into short_links(id,code,destination,status,created_at,expires_at) values(?, 'Concur01','https://example.test','ACTIVE',?,?)",link,java.sql.Timestamp.from(now),java.sql.Timestamp.from(now.plus(Duration.ofDays(2))));
        jdbc.update("insert into url_reputation_reviews(link_id,created_at) values(?,?)",link,java.sql.Timestamp.from(now));
        jdbc.update("insert into url_reputation_review_jobs(id,link_id,kind,generation,status,attempts,available_at,lease_until,created_at) values(?,?,'INITIAL',1,'RUNNING',4,?,?,?)",job,link,java.sql.Timestamp.from(now),java.sql.Timestamp.from(now.minusSeconds(1)),java.sql.Timestamp.from(now));
        var ready=new CountDownLatch(2); var start=new CountDownLatch(1); var executor=Executors.newFixedThreadPool(2);
        try {
            java.util.concurrent.Callable<ReviewJobStore.Claim> claimant=() -> { ready.countDown(); start.await(); return store.claimDue(now,Duration.ofMinutes(5)); };
            var first=executor.submit(claimant); var second=executor.submit(claimant); ready.await(); start.countDown();
            assertThat(java.util.Arrays.asList(first.get(),second.get()).stream().filter(java.util.Objects::nonNull)).hasSize(1);
        } finally { executor.shutdownNow(); }
        assertThat(jdbc.queryForObject("select attempts from url_reputation_review_jobs where id=?",Integer.class,job)).isEqualTo(5);
        assertThat(jdbc.queryForObject("select count(*) from url_reputation_review_attempts where job_id=? and attempt_number=5",Integer.class,job)).isEqualTo(1);
    }
}
