package com.shortlink.analytics;

import java.time.LocalDate;

public record AnalyticsDailyRow(LocalDate date, String countryCode, String botLabel, long count) { }
