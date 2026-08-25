package com.shortlink.reputation.domain;

import java.time.Instant;
import java.util.UUID;

public record ReputationReview(UUID linkId, ReputationStatus status, ReputationMatch match,
                               int generation, Instant createdAt, Instant checkedAt,
                               Instant verdictExpiresAt, String lastErrorCode, Instant lastErrorAt) {
    public ReputationReview {
        if (linkId == null || status == null || generation < 1 || createdAt == null) {
            throw new IllegalArgumentException("linkId, status, generation, and createdAt are required");
        }
        if ((lastErrorCode == null) != (lastErrorAt == null)) {
            throw new IllegalArgumentException("last error code and timestamp must be provided together");
        }
    }

    public ReputationReview clearErrorBefore(Instant cutoff) {
        if (cutoff == null) throw new IllegalArgumentException("cutoff is required");
        return lastErrorAt != null && lastErrorAt.isBefore(cutoff)
                ? new ReputationReview(linkId, status, match, generation, createdAt, checkedAt,
                verdictExpiresAt, null, null)
                : this;
    }
}
