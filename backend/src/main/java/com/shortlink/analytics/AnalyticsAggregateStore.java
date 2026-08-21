package com.shortlink.analytics;

import java.time.LocalDate;

public interface AnalyticsAggregateStore {
    boolean record(AnalyticsObservation observation);

    int purgeBefore(LocalDate firstRetainedDay);
}
