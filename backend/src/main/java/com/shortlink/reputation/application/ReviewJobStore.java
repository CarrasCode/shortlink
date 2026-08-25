package com.shortlink.reputation.application;

import java.time.Duration;
import java.time.Instant;
import java.time.YearMonth;
import java.util.UUID;

public interface ReviewJobStore {
    record Claim(UUID jobId, UUID linkId, UUID leaseToken, String destination, String kind, int generation,
                 int attempt, Instant createdAt, Instant deadline, String currentStatus) { }
    Claim claimDue(Instant now, Duration lease);
    boolean reserveQuota(YearMonth month);
    void complete(Claim claim, ReputationLookupResult result, Instant now);
    void retry(Claim claim, String error, Instant availableAt, boolean exhausted, Instant now);
    void purge(Instant cutoff);
    default void scheduleBlockedRevalidations(Instant now) { }
}
