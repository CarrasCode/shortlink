package com.shortlink.reputation.infrastructure.persistence;

import com.shortlink.reputation.infrastructure.configuration.ReputationMaintenanceProperties;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public final class JdbcMaintenanceCommandService {
    private static final String REJECTED = "maintenance command rejected";
    private static final int MAX_REASON = 500;
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transaction;
    private final ReputationMaintenanceProperties authorization;

    public JdbcMaintenanceCommandService(JdbcTemplate jdbc, PlatformTransactionManager transactions,
                                         ReputationMaintenanceProperties authorization) {
        this.jdbc = jdbc;
        this.transaction = new TransactionTemplate(transactions);
        this.authorization = authorization;
    }

    public void execute(String action, String target, String actor, String reason) {
        UUID linkId = parseAndAuthorize(action, target, actor, reason);
        transaction.executeWithoutResult(status -> apply(action, linkId, actor, reason));
    }

    private UUID parseAndAuthorize(String action, String target, String actor, String reason) {
        if (!"approve".equals(action) && !"unblock".equals(action) && !"replay".equals(action)
                || target == null || actor == null || reason == null || reason.isBlank()
                || reason.length() > MAX_REASON || reason.chars().anyMatch(c -> c < 32 || c == 127)
                || !authorization.authorizes(actor)) throw new IllegalArgumentException(REJECTED);
        try { return UUID.fromString(target); }
        catch (IllegalArgumentException invalid) { throw new IllegalArgumentException(REJECTED); }
    }

    private void apply(String action, UUID linkId, String actor, String reason) {
        Review review = jdbc.query("SELECT status,generation FROM url_reputation_reviews WHERE link_id=? FOR UPDATE",
                (rs, n) -> new Review(rs.getString(1), rs.getInt(2)), linkId).stream().findFirst()
                .orElseThrow(() -> new IllegalArgumentException(REJECTED));
        jdbc.query("SELECT id FROM url_reputation_review_jobs WHERE link_id=? FOR UPDATE", (rs, n) -> rs.getObject(1, UUID.class), linkId);
        switch (action) {
            case "approve" -> transition(linkId, review, "PENDING", "INITIAL", "REVIEWED", "MANUAL_APPROVAL", actor, reason);
            case "unblock" -> transition(linkId, review, "BLOCKED", "REVALIDATION", "REVIEWED", "MANUAL_UNBLOCK", actor, reason);
            case "replay" -> replay(linkId, review, actor, reason);
            default -> throw new IllegalArgumentException(REJECTED);
        }
    }

    private void transition(UUID linkId, Review review, String required, String kind, String next,
                            String action, String actor, String reason) {
        if (!required.equals(review.status)) throw new IllegalArgumentException(REJECTED);
        jdbc.update("UPDATE url_reputation_review_jobs SET status='CANCELLED',lease_token=NULL,lease_until=NULL "
                        + "WHERE link_id=? AND generation=? AND kind=? AND status IN ('PENDING','RUNNING')",
                linkId, review.generation, kind);
        jdbc.update("UPDATE url_reputation_reviews SET status=? WHERE link_id=? AND generation=?", next, linkId, review.generation);
        audit(linkId, review.generation, actor, reason, action, review.status, next);
    }

    private void replay(UUID linkId, Review review, String actor, String reason) {
        Integer active = jdbc.queryForObject("SELECT count(*) FROM url_reputation_review_jobs "
                        + "WHERE link_id=? AND status IN ('PENDING','RUNNING')", Integer.class, linkId);
        if (active != null && active > 0) throw new IllegalArgumentException(REJECTED);
        int generation = review.generation + 1;
        String kind = "BLOCKED".equals(review.status) ? "REVALIDATION" : "INITIAL";
        jdbc.update("UPDATE url_reputation_reviews SET generation=? WHERE link_id=?", generation, linkId);
        jdbc.update("INSERT INTO url_reputation_review_jobs(id,link_id,kind,generation,status,attempts,available_at) "
                        + "VALUES(?,?,? ,?,'PENDING',0,CURRENT_TIMESTAMP)", UUID.randomUUID(), linkId, kind, generation);
        audit(linkId, generation, actor, reason, "REPLAY", review.status, review.status);
    }

    private void audit(UUID linkId, int generation, String actor, String reason, String action,
                       String previous, String next) {
        jdbc.update("INSERT INTO url_reputation_review_audit(link_id,generation,actor,reason,action,previous_status,new_status) "
                        + "VALUES(?,?,?,?,?,?,?)", linkId, generation, actor, reason, action, previous, next);
    }

    private record Review(String status, int generation) { }
}
