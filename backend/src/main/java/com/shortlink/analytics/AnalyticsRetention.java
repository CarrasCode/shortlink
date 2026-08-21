package com.shortlink.analytics;

import java.time.LocalDate;

public final class AnalyticsRetention {
    private AnalyticsRetention() { }

    public static LocalDate start(LocalDate today) {
        return today.minusMonths(12).plusDays(1);
    }
}
