package com.shortlink.reputation;

import static org.assertj.core.api.Assertions.assertThat;

import com.shortlink.reputation.application.ReputationOwnerProjection;
import com.shortlink.reputation.domain.ReputationMatch;
import com.shortlink.reputation.domain.ReputationReview;
import com.shortlink.reputation.domain.ReputationStatus;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ReputationDomainTest {
    private static final Instant CREATED = Instant.parse("2026-01-01T00:00:00Z");

    @Test
    void absenceIsNullButAnUnresolvedEligibleReviewIsPending() {
        assertThat(ReputationOwnerProjection.from(Optional.empty())).isNull();
        var review = review(ReputationStatus.PENDING, null, null);
        assertThat(ReputationOwnerProjection.from(Optional.of(review)).status())
                .isEqualTo(ReputationStatus.PENDING);
    }

    @Test
    void preservesStatesMatchesGenerationAndTimestamps() {
        var checked = CREATED.plusSeconds(60);
        var review = new ReputationReview(UUID.randomUUID(), ReputationStatus.BLOCKED,
                ReputationMatch.MALWARE, 3, CREATED, checked, checked.plusSeconds(3600),
                "provider-timeout", checked);

        assertThat(review.status()).isEqualTo(ReputationStatus.BLOCKED);
        assertThat(review.match()).isEqualTo(ReputationMatch.MALWARE);
        assertThat(review.generation()).isEqualTo(3);
        assertThat(review.createdAt()).isEqualTo(CREATED);
        assertThat(review.checkedAt()).isEqualTo(checked);
    }

    @Test
    void clearsOnlyExpiredTimestampedErrors() {
        var review = review(ReputationStatus.PENDING, "timeout", CREATED.plusSeconds(10));
        assertThat(review.clearErrorBefore(CREATED.plusSeconds(20)).lastErrorCode()).isNull();
        assertThat(review.clearErrorBefore(CREATED.plusSeconds(5)).lastErrorCode()).isEqualTo("timeout");
    }

    private static ReputationReview review(ReputationStatus status, String error, Instant errorAt) {
        return new ReputationReview(UUID.randomUUID(), status, null, 1, CREATED, null, null, error, errorAt);
    }
}
