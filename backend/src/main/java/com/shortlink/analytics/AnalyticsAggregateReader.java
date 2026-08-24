package com.shortlink.analytics;

import java.time.LocalDate;
import java.util.UUID;

public interface AnalyticsAggregateReader {
    AnalyticsReadSnapshot read(UUID linkId, LocalDate firstDay, LocalDate lastDay);
    AnalyticsReadSnapshot readOwner(UUID ownerId, LocalDate firstDay, LocalDate lastDay);
    long lifetimeTotal(UUID linkId);

    long dailyTotal(UUID linkId, LocalDate firstDay, LocalDate lastDay);
}
