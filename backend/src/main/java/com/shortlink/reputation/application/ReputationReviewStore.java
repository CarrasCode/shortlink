package com.shortlink.reputation.application;

import com.shortlink.reputation.domain.ReputationReview;
import java.util.Optional;
import java.util.UUID;

public interface ReputationReviewStore {
    Optional<ReputationReview> findByLinkId(UUID linkId);
}
