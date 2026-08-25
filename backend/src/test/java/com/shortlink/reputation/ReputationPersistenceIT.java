package com.shortlink.reputation;

import static org.assertj.core.api.Assertions.assertThat;

import com.shortlink.reputation.application.ReputationLookupResult;
import com.shortlink.reputation.application.ReviewJobStore;
import com.shortlink.reputation.domain.ReputationMatch;
import com.shortlink.reputation.infrastructure.persistence.JdbcReviewJobStore;
import java.time.*;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import org.testcontainers.utility.DockerImageName;

@Testcontainers
class ReputationPersistenceIT {
    @Container static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));
    private JdbcTemplate jdbc; private JdbcReviewJobStore store; private Instant now;

    @BeforeEach void setUp() {
        Flyway.configure().dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword()).locations("classpath:db/migration").load().migrate();
        jdbc = new JdbcTemplate(new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword()));
        store = new JdbcReviewJobStore(jdbc); now = Instant.parse("2026-01-01T00:00:00Z");
        jdbc.update("DELETE FROM url_reputation_review_audit"); jdbc.update("DELETE FROM url_reputation_review_attempts"); jdbc.update("DELETE FROM url_reputation_review_jobs"); jdbc.update("DELETE FROM url_reputation_reviews"); jdbc.update("DELETE FROM short_link_identifier_reservations"); jdbc.update("DELETE FROM short_links");
    }

    @Test void expiredLeaseRecoveryStopsAtFiveAttemptsAndAtDeadline() {
        UUID link=UUID.randomUUID(), job=UUID.randomUUID();
        jdbc.update("INSERT INTO short_links(id,code,destination,status,created_at,expires_at) VALUES(?, 'Ab12cd34',?,'ACTIVE',?,?)",link,"https://example.test",Timestamp(now),Timestamp(now.plus(Duration.ofDays(1))));
        jdbc.update("INSERT INTO url_reputation_reviews(link_id) VALUES(?)",link);
        jdbc.update("INSERT INTO url_reputation_review_jobs(id,link_id,kind,generation,status,attempts,available_at,lease_until) VALUES(?,?, 'INITIAL',1,'PENDING',4,?,NULL)",job,link,Timestamp(now));
        var fifth=store.claimDue(now,Duration.ofMinutes(5)); assertThat(fifth.attempt()).isEqualTo(5);
        jdbc.update("UPDATE url_reputation_review_jobs SET lease_until=? WHERE id=?",Timestamp(now.minusSeconds(1)),job);
        assertThat(store.claimDue(now,Duration.ofMinutes(5))).isNull();
        assertThat(jdbc.queryForObject("SELECT attempts FROM url_reputation_review_jobs WHERE id=?",Integer.class,job)).isEqualTo(5);

        jdbc.update("UPDATE url_reputation_review_jobs SET attempts=0,status='PENDING' WHERE id=?",job);
        jdbc.update("UPDATE url_reputation_review_jobs SET created_at=? WHERE id=?",Timestamp(now.minus(Duration.ofHours(24))),job);
        assertThat(store.claimDue(now,Duration.ofMinutes(5))).isNull();
    }

    @Test void completionExpiresAndRevalidatesOnlyBlockedVerdictsWithoutAutomaticUnblock() {
        UUID blocked=insertReview("Blocked1", "BLOCKED", now.minusSeconds(1));
        UUID reviewed=insertReview("Reviewed", "REVIEWED", now.minusSeconds(1));
        jdbc.update("UPDATE url_reputation_reviews SET latest_match='MALWARE' WHERE link_id=?",blocked);
        store.scheduleBlockedRevalidations(now);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM url_reputation_review_jobs WHERE link_id=? AND kind='REVALIDATION'",Integer.class,blocked)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM url_reputation_review_jobs WHERE link_id=? AND kind='REVALIDATION'",Integer.class,reviewed)).isZero();

        var claim=store.claimDue(now,Duration.ofMinutes(5));
        store.complete(claim,new ReputationLookupResult(null),now);
        assertThat(jdbc.queryForObject("SELECT status FROM url_reputation_reviews WHERE link_id=?",String.class,blocked)).isEqualTo("BLOCKED");
        assertThat(jdbc.queryForObject("SELECT latest_match FROM url_reputation_reviews WHERE link_id=?",String.class,blocked)).isEqualTo("MALWARE");
        assertThat(jdbc.queryForObject("SELECT checked_at FROM url_reputation_reviews WHERE link_id=?",java.sql.Timestamp.class,blocked).toInstant()).isEqualTo(now);
        assertThat(jdbc.queryForObject("SELECT verdict_expires_at FROM url_reputation_reviews WHERE link_id=?",java.sql.Timestamp.class,blocked).toInstant()).isEqualTo(now.plus(Duration.ofHours(24)));
        jdbc.update("UPDATE url_reputation_reviews SET verdict_expires_at=? WHERE link_id=?",Timestamp(now.minusSeconds(1)),blocked);
        store.scheduleBlockedRevalidations(now);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM url_reputation_review_jobs WHERE link_id=? AND kind='REVALIDATION'",Integer.class,blocked)).isEqualTo(2);
    }

    @Test void purgeRemovesOldAttemptAndErrorMetadataButRetainsVerdictAndAudit() {
        UUID link=insertReview("Purge123", "BLOCKED", now.plus(Duration.ofDays(1)));
        UUID job=jdbc.queryForObject("SELECT id FROM url_reputation_review_jobs WHERE link_id=?",UUID.class,link);
        jdbc.update("UPDATE url_reputation_review_jobs SET last_error_code='OLD',last_error_at=? WHERE id=?",Timestamp(now.minus(Duration.ofDays(91))),job);
        jdbc.update("UPDATE url_reputation_reviews SET latest_match='MALWARE',last_error_code='OLD',last_error_at=? WHERE link_id=?",Timestamp(now.minus(Duration.ofDays(91))),link);
        jdbc.update("INSERT INTO url_reputation_review_attempts(job_id,attempt_number,scheduled_at,completed_at) VALUES(?,1,?,?)",job,Timestamp(now.minus(Duration.ofDays(91))),Timestamp(now.minus(Duration.ofDays(91))));
        jdbc.update("INSERT INTO url_reputation_review_audit(link_id,generation,actor,reason,action) VALUES(?,1,'maintainer','retained','MANUAL_UNBLOCK')",link);
        store.purge(now.minus(Duration.ofDays(90)));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM url_reputation_review_attempts WHERE job_id=?",Integer.class,job)).isZero();
        assertThat(jdbc.queryForObject("SELECT last_error_code FROM url_reputation_reviews WHERE link_id=?",String.class,link)).isNull();
        assertThat(jdbc.queryForObject("SELECT latest_match FROM url_reputation_reviews WHERE link_id=?",String.class,link)).isEqualTo("MALWARE");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM url_reputation_review_audit WHERE link_id=?",Integer.class,link)).isEqualTo(1);
    }

    @Test void quotaStopsTheNinetyThousandAndAllowsNoMoreReservations() {
        jdbc.update("INSERT INTO url_reputation_monthly_quota(month_start,reserved_calls) VALUES('2026-01-01',89999)");
        assertThat(store.reserveQuota(YearMonth.of(2026,1))).isTrue();
        assertThat(store.reserveQuota(YearMonth.of(2026,1))).isFalse();
    }

    private UUID insertReview(String code, String status, Instant expiresAt) {
        UUID link=UUID.randomUUID(), job=UUID.randomUUID();
        jdbc.update("INSERT INTO short_links(id,code,destination,status,created_at,expires_at) VALUES(?,?,?,'ACTIVE',?,?)",link,code,"https://example.test",Timestamp(now),Timestamp(now.plus(Duration.ofDays(2))));
        jdbc.update("INSERT INTO url_reputation_reviews(link_id,status,created_at,verdict_expires_at) VALUES(?,?,?,?)",link,status,Timestamp(now),Timestamp(expiresAt));
        jdbc.update("INSERT INTO url_reputation_review_jobs(id,link_id,kind,generation,status,available_at) VALUES(?,?, 'INITIAL',1,'DONE',?)",job,link,Timestamp(now));
        return link;
    }

    private static java.sql.Timestamp Timestamp(Instant value) { return java.sql.Timestamp.from(value); }
}
