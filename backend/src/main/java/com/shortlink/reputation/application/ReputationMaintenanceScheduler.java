package com.shortlink.reputation.application;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ReputationMaintenanceScheduler {
    private final ReviewJobStore store;
    private final Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    public ReputationMaintenanceScheduler(ReviewJobStore store) {
        this(store, Clock.systemUTC());
    }

    public ReputationMaintenanceScheduler(ReviewJobStore store, Clock clock) {
        this.store = store;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${SHORTLINK_REPUTATION_MAINTENANCE_DELAY:3600000}")
    public void run() {
        Instant now = clock.instant();
        store.scheduleBlockedRevalidations(now);
        store.purge(now.minus(Duration.ofDays(90)));
    }
}
