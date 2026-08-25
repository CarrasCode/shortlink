package com.shortlink.reputation.infrastructure.persistence;

import com.shortlink.reputation.application.ReviewJobEnqueuer;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcReviewJobEnqueuer implements ReviewJobEnqueuer {
    private final JdbcTemplate jdbc;

    public JdbcReviewJobEnqueuer(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void enqueueInitial(UUID linkId, String destination) {
        jdbc.update("insert into url_reputation_reviews(link_id, status, generation) values (?, 'PENDING', 1)", linkId);
        jdbc.update("insert into url_reputation_review_jobs(id, link_id, kind, generation, status, attempts, available_at) "
                        + "values (?, ?, 'INITIAL', 1, 'PENDING', 0, CURRENT_TIMESTAMP)",
                UUID.randomUUID(), linkId);
    }
}
