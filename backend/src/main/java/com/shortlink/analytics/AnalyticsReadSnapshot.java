package com.shortlink.analytics;

import java.time.Instant;
import java.util.List;

public record AnalyticsReadSnapshot(long lifetimeTotal, List<AnalyticsDailyRow> daily, Instant dataAsOf) { }
