package com.shortlink.analytics;

import java.time.LocalDate;
import java.util.UUID;

public interface AnalyticsAggregateReader {
    long lifetimeTotal(UUID linkId);

    long dailyTotal(UUID linkId, LocalDate firstDay, LocalDate lastDay);
}
