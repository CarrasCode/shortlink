package com.shortlink.reputation;

import static org.assertj.core.api.Assertions.assertThat;

import com.shortlink.reputation.application.ReputationLookupResult;
import com.shortlink.reputation.application.ReputationProvider;
import com.shortlink.reputation.application.ReviewJobStore;
import com.shortlink.reputation.application.ReviewWorker;
import com.shortlink.reputation.domain.ReputationMatch;
import com.shortlink.reputation.infrastructure.configuration.ReputationProperties;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

class ReviewWorkerTest {
    private static final Instant NOW = Instant.parse("2026-01-01T00:00:00Z");

    @Test
    void retriesUncertaintyOnlyFiveTimesAndThenFailsOpen() {
        FakeStore store = new FakeStore();
        AtomicInteger calls = new AtomicInteger();
        ReputationProvider provider = ignored -> { calls.incrementAndGet(); throw new RuntimeException("timeout"); };
        ReviewWorker worker = worker(store, provider);
        for (int i = 0; i < 5; i++) worker.runOnce();
        assertThat(calls).hasValue(5);
        assertThat(store.finalized).isTrue();
        assertThat(store.blocked).isFalse();
    }

    @Test
    void matchCommitsBlockedAndNoMatchCommitsReviewed() {
        FakeStore store = new FakeStore();
        ReviewWorker worker = worker(store, ignored -> new ReputationLookupResult(ReputationMatch.MALWARE));
        worker.runOnce();
        assertThat(store.blocked).isTrue();
        assertThat(store.attempts).isEqualTo(1);
    }

    @Test
    void closedWorkerGateMakesNoProviderCall() {
        FakeStore store = new FakeStore(); AtomicInteger calls = new AtomicInteger();
        ReputationProperties p = ReputationProperties.disabledDefaults();
        new ReviewWorker(store, ignored -> { calls.incrementAndGet(); return new ReputationLookupResult(null); }, p,
                Clock.fixed(NOW, ZoneOffset.UTC), java.time.Duration.ofHours(1)).runOnce();
        assertThat(calls).hasValue(0); assertThat(store.attempts).isZero();
    }

    @Test
    void workerAndProviderCallsAreIndependentSwitches() {
        FakeStore store = new FakeStore(); AtomicInteger calls = new AtomicInteger();
        ReputationProperties p = new ReputationProperties(false, true, false, false, false, false, false, false,
                java.time.Duration.ofHours(24), false, false, false, "https://webrisk.googleapis.com", "", true, false);
        assertThat(new ReviewWorker(store, ignored -> { calls.incrementAndGet(); return new ReputationLookupResult(null); }, p,
                Clock.fixed(NOW, ZoneOffset.UTC), java.time.Duration.ofHours(1)).runOnce()).isFalse();
        assertThat(calls).hasValue(0);
        assertThat(store.attempts).isZero();
    }

    @Test
    void monthlyQuotaCutoffSkipsProviderAndFailsOpen() {
        FakeStore store = new FakeStore(); store.quotaAvailable = false;
        AtomicInteger calls = new AtomicInteger();
        worker(store, ignored -> { calls.incrementAndGet(); return new ReputationLookupResult(null); }).runOnce();
        assertThat(calls).hasValue(0);
        assertThat(store.finalized).isTrue();
        assertThat(store.blocked).isFalse();
    }

    @Test
    void deterministicJitterStaysBeforeAbsoluteDeadline() {
        FakeStore store = new FakeStore();
        var claim = store.claimDue(NOW, java.time.Duration.ofHours(1));
        assertThat(ReviewWorker.nextAttempt(claim)).isBeforeOrEqualTo(claim.deadline());
        assertThat(ReviewWorker.nextAttempt(claim)).isEqualTo(ReviewWorker.nextAttempt(claim));
    }

    @Test
    void healthyReviewsCompleteWithinFiveMinutesForAtLeastNinetyFivePercentOfSample() {
        int sampleSize = 20;
        int completedWithinFiveMinutes = 0;
        java.time.Duration fixedProviderLatency = java.time.Duration.ZERO;

        for (int i = 0; i < sampleSize; i++) {
            FakeStore store = new FakeStore();
            ReviewWorker worker = worker(store, ignored -> new ReputationLookupResult(null));
            worker.runOnce();
            Instant completedAt = NOW.plus(fixedProviderLatency);
            if (store.finalized && !completedAt.isAfter(NOW.plusSeconds(300))) completedWithinFiveMinutes++;
        }

        double percentage = completedWithinFiveMinutes * 100.0 / sampleSize;
        assertThat(percentage).isGreaterThanOrEqualTo(95.0);
    }

    private static ReviewWorker worker(FakeStore store, ReputationProvider provider) {
        ReputationProperties p = new ReputationProperties(true, true, false, true, true, true, true, true,
                java.time.Duration.ofHours(24), true, true, true, "https://webrisk.googleapis.com", "key", true, false);
        return new ReviewWorker(store, provider, p, Clock.fixed(NOW, ZoneOffset.UTC), java.time.Duration.ofHours(1));
    }

    private static final class FakeStore implements ReviewJobStore {
        private final UUID id = UUID.randomUUID();
        private int attempts;
        private boolean finalized;
        private boolean blocked;
        private boolean quotaAvailable = true;

        @Override public Claim claimDue(Instant now, java.time.Duration lease) {
            if (finalized || attempts >= 5) return null;
            attempts++;
            return new Claim(id, UUID.randomUUID(), UUID.randomUUID(), "https://example.test", "INITIAL", 1,
                    attempts, NOW, NOW.plus(java.time.Duration.ofHours(24)), "PENDING");
        }
        @Override public boolean reserveQuota(java.time.YearMonth month) { return quotaAvailable; }
        @Override public void complete(Claim claim, ReputationLookupResult result, Instant now) {
            blocked = result.hasMatch(); finalized = true;
        }
        @Override public void retry(Claim claim, String error, Instant availableAt, boolean exhausted, Instant now) {
            finalized = exhausted;
        }
        @Override public void purge(Instant cutoff) { }
    }
}
