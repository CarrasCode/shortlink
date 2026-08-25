package com.shortlink.reputation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shortlink.reputation.infrastructure.configuration.ReputationMaintenanceProperties;
import com.shortlink.reputation.infrastructure.persistence.JdbcMaintenanceCommandService;
import java.time.Instant;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import org.testcontainers.utility.DockerImageName;

@Testcontainers
class MaintenanceAuditIT {
    @Container static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));
    private JdbcTemplate jdbc; private JdbcMaintenanceCommandService service; private UUID link;
    private final UUID job = UUID.randomUUID();
    private final Instant now = Instant.parse("2026-01-01T00:00:00Z");

    @BeforeEach void setUp() {
        Flyway.configure().dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword()).locations("classpath:db/migration").load().migrate();
        var dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        jdbc = new JdbcTemplate(dataSource);
        service = new JdbcMaintenanceCommandService(jdbc, new DataSourceTransactionManager(dataSource), new ReputationMaintenanceProperties(true, "maintainer"));
        jdbc.update("DELETE FROM url_reputation_review_audit"); jdbc.update("DELETE FROM url_reputation_review_attempts");
        jdbc.update("DELETE FROM url_reputation_review_jobs"); jdbc.update("DELETE FROM url_reputation_reviews");
        jdbc.update("DELETE FROM short_link_identifier_reservations"); jdbc.update("DELETE FROM short_links");
        link = UUID.randomUUID();
        jdbc.update("INSERT INTO short_links(id,code,destination,status,created_at,expires_at) VALUES(?, 'Maint123',?,'ACTIVE',?,?)", link, "https://example.test", java.sql.Timestamp.from(now), java.sql.Timestamp.from(now.plusSeconds(86400)));
    }

    @Test void approveCancelsInitialGenerationAndAuditsTransition() {
        review("PENDING", null); activeJob("INITIAL", 1, "PENDING");
        service.execute("approve", link.toString(), "maintainer", "reviewed by maintainer");
        assertThat(status()).isEqualTo("REVIEWED");
        assertThat(jdbc.queryForObject("SELECT status FROM url_reputation_review_jobs WHERE id=?", String.class, job)).isEqualTo("CANCELLED");
        assertThat(audit()).containsExactly("MANUAL_APPROVAL|PENDING|REVIEWED|maintainer");
    }

    @Test void acceptsMaximumReasonLengthAndAuditsIt() {
        review("PENDING", null); activeJob("INITIAL", 1, "PENDING");
        String reason = "x".repeat(500);
        service.execute("approve", link.toString(), "maintainer", reason);
        assertThat(jdbc.queryForObject("SELECT length(reason) FROM url_reputation_review_audit WHERE link_id=?", Integer.class, link)).isEqualTo(500);
    }

    @Test void unblockRetainsProviderMatchAndAuditsTransition() {
        review("BLOCKED", "MALWARE"); activeJob("REVALIDATION", 1, "PENDING");
        service.execute("unblock", link.toString(), "maintainer", "false positive confirmed");
        assertThat(status()).isEqualTo("REVIEWED");
        assertThat(jdbc.queryForObject("SELECT latest_match FROM url_reputation_reviews WHERE link_id=?", String.class, link)).isEqualTo("MALWARE");
        assertThat(audit()).containsExactly("MANUAL_UNBLOCK|BLOCKED|REVIEWED|maintainer");
    }

    @Test void replayCreatesNextGenerationWithoutAutomaticallyUnblocking() {
        review("BLOCKED", "SOCIAL_ENGINEERING");
        service.execute("replay", link.toString(), "maintainer", "recheck provider verdict");
        assertThat(status()).isEqualTo("BLOCKED");
        assertThat(jdbc.queryForObject("SELECT generation FROM url_reputation_reviews WHERE link_id=?", Integer.class, link)).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT kind FROM url_reputation_review_jobs WHERE link_id=?", String.class, link)).isEqualTo("REVALIDATION");
        assertThat(audit()).containsExactly("REPLAY|BLOCKED|BLOCKED|maintainer");
    }

    @Test void rejectsPreconditionAndActiveReplayWithoutMutation() {
        review("REVIEWED", null);
        assertThatThrownBy(() -> service.execute("approve", link.toString(), "maintainer", "not pending")).hasMessage("maintenance command rejected");
        jdbc.update("UPDATE url_reputation_reviews SET status='PENDING' WHERE link_id=?", link); activeJob("INITIAL", 1, "PENDING");
        assertThatThrownBy(() -> service.execute("replay", link.toString(), "maintainer", "active job")).hasMessage("maintenance command rejected");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM url_reputation_review_audit", Integer.class)).isZero();
    }

    @Test void auditFailureRollsBackStateAndJobMutation() {
        review("PENDING", null); activeJob("INITIAL", 1, "PENDING");
        jdbc.execute("CREATE FUNCTION reject_maintenance_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit failure'; END; $$");
        jdbc.execute("CREATE TRIGGER reject_maintenance_audit BEFORE INSERT ON url_reputation_review_audit FOR EACH ROW EXECUTE FUNCTION reject_maintenance_audit()");
        try {
            assertThatThrownBy(() -> service.execute("approve", link.toString(), "maintainer", "rollback me"))
                    .hasMessageContaining("audit failure");
            assertThat(status()).isEqualTo("PENDING");
            assertThat(jdbc.queryForObject("SELECT status FROM url_reputation_review_jobs WHERE id=?", String.class, job)).isEqualTo("PENDING");
            assertThat(jdbc.queryForObject("SELECT count(*) FROM url_reputation_review_audit", Integer.class)).isZero();
        } finally {
            jdbc.execute("DROP TRIGGER reject_maintenance_audit ON url_reputation_review_audit");
            jdbc.execute("DROP FUNCTION reject_maintenance_audit()");
        }
    }

    private void review(String state, String match) {
        jdbc.update("INSERT INTO url_reputation_reviews(link_id,status,latest_match,generation,created_at) VALUES(?,?,?,1,?)", link, state, match, java.sql.Timestamp.from(now));
    }
    private void activeJob(String kind, int generation, String state) {
        jdbc.update("INSERT INTO url_reputation_review_jobs(id,link_id,kind,generation,status,attempts,available_at) VALUES(?,?,?,?,?,0,?)", job, link, kind, generation, state, java.sql.Timestamp.from(now));
    }
    private String status() { return jdbc.queryForObject("SELECT status FROM url_reputation_reviews WHERE link_id=?", String.class, link); }
    private java.util.List<String> audit() { return jdbc.query("SELECT action,previous_status,new_status,actor FROM url_reputation_review_audit WHERE link_id=?", (rs,n) -> rs.getString(1)+"|"+rs.getString(2)+"|"+rs.getString(3)+"|"+rs.getString(4), link); }
}
