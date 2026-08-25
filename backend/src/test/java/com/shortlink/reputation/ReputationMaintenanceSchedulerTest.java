package com.shortlink.reputation;

import static org.mockito.Mockito.verify;

import com.shortlink.reputation.application.ReputationMaintenanceScheduler;
import com.shortlink.reputation.application.ReviewJobStore;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class ReputationMaintenanceSchedulerTest {
    @Test
    void schedulesRevalidationAndPurgesNinetyDayMetadataWithoutAProvider() {
        Instant now=Instant.parse("2026-01-01T00:00:00Z");
        ReviewJobStore store=org.mockito.Mockito.mock(ReviewJobStore.class);
        var scheduler=new ReputationMaintenanceScheduler(store,Clock.fixed(now,ZoneOffset.UTC));
        scheduler.run();
        verify(store).scheduleBlockedRevalidations(now);
        verify(store).purge(now.minus(Duration.ofDays(90)));
    }
}
