package com.shortlink.analytics;

import java.time.*;
import java.util.*;

public record OwnerAnalyticsResponse(long lifetimeTotal, List<Daily> daily, Map<String, Long> countries,
        Map<String, Long> botTotals, LocalDate retentionStart, Instant dataAsOf, boolean stale) {
    public record Daily(LocalDate date, long count) { }
}
