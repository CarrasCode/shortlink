package com.shortlink.reputation.application;

import com.shortlink.reputation.domain.ReputationReview;
import com.shortlink.reputation.domain.ReputationStatus;
import java.time.Instant;
import java.util.Optional;

public record ReputationOwnerProjection(ReputationStatus status, Instant checkedAt, Instant verdictExpiresAt) {
    public static ReputationOwnerProjection from(Optional<ReputationReview> review) {
        return review.map(value -> new ReputationOwnerProjection(value.status(), value.checkedAt(),
                value.verdictExpiresAt())).orElse(null);
    }
}
