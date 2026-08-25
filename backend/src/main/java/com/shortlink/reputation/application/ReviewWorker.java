package com.shortlink.reputation.application;

import com.shortlink.reputation.infrastructure.configuration.ReputationProperties;
import java.time.*;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnBean(ReputationProvider.class)
public class ReviewWorker {
    private final ReviewJobStore store;
    private final ReputationProvider provider;
    private final ReputationProperties properties;
    private final Clock clock;
    private final Duration lease;

    @Autowired
    public ReviewWorker(ReviewJobStore store, ReputationProvider provider, ReputationProperties properties) {
        this(store, provider, properties, Clock.systemUTC(), Duration.ofHours(1));
    }

    public ReviewWorker(ReviewJobStore store, ReputationProvider provider, ReputationProperties properties,
                        Clock clock, Duration lease) {
        this.store = store; this.provider = provider; this.properties = properties; this.clock = clock; this.lease = lease;
    }

    @Scheduled(fixedDelayString = "${SHORTLINK_REPUTATION_WORKER_DELAY:1000}")
    public void scheduled() { if (properties.workerEnabled()) runOnce(); }

    public boolean runOnce() {
        if (!properties.workerEnabled()
                || (!properties.observeOnlyRecordingAllowed() && !properties.enforcementAllowed())) return false;
        Instant now = clock.instant();
        ReviewJobStore.Claim job = store.claimDue(now, lease);
        if (job == null) return false;
        if (!now.isBefore(job.deadline())) { store.retry(job, "DEADLINE_EXPIRED", job.deadline(), true, now); return true; }
        if (!store.reserveQuota(YearMonth.from(now.atZone(ZoneOffset.UTC)))) {
            store.retry(job, "MONTHLY_QUOTA_EXHAUSTED", job.deadline(), true, now); return true;
        }
        try {
            ReputationLookupResult result = provider.lookup(job.destination());
            store.complete(job, result, now);
        } catch (RuntimeException e) {
            boolean exhausted = job.attempt() >= 5;
            Instant next = exhausted ? job.deadline() : nextAttempt(job);
            store.retry(job, "PROVIDER_UNCERTAIN", next, exhausted || !next.isBefore(job.deadline()), now);
        }
        return true;
    }

    public static Instant nextAttempt(ReviewJobStore.Claim job) {
        long[] seconds = {0, 300, 1800, 7200, 82800};
        long base = seconds[Math.min(job.attempt(), 4)];
        int percent = Math.floorMod(job.jobId().getLeastSignificantBits(), 21) - 10;
        long jittered = base * (100L + percent) / 100L;
        Instant candidate = job.createdAt().plusSeconds(jittered);
        Instant latestSafeSchedule = job.deadline().minusSeconds(1);
        return candidate.isBefore(job.deadline()) ? candidate : latestSafeSchedule;
    }
}
