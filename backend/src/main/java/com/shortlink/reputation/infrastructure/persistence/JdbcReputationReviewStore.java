package com.shortlink.reputation.infrastructure.persistence;

import com.shortlink.reputation.application.ReputationReviewStore;
import com.shortlink.reputation.domain.ReputationMatch;
import com.shortlink.reputation.domain.ReputationReview;
import com.shortlink.reputation.domain.ReputationStatus;
import java.sql.Timestamp;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcReputationReviewStore implements ReputationReviewStore {
    private final JdbcTemplate jdbc;
    public JdbcReputationReviewStore(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Override
    public Optional<ReputationReview> findByLinkId(UUID linkId) {
        return jdbc.query("SELECT link_id,status,latest_match,generation,created_at,checked_at,verdict_expires_at,last_error_code,last_error_at "
                + "FROM url_reputation_reviews WHERE link_id=?", (rs, n) -> new ReputationReview(linkId,
                ReputationStatus.valueOf(rs.getString(2)), rs.getString(3) == null ? null : ReputationMatch.valueOf(rs.getString(3)),
                rs.getInt(4), rs.getTimestamp(5).toInstant(), instant(rs.getTimestamp(6)), instant(rs.getTimestamp(7)),
                rs.getString(8), instant(rs.getTimestamp(9))), linkId).stream().findFirst();
    }

    private static java.time.Instant instant(Timestamp value) { return value == null ? null : value.toInstant(); }
}
