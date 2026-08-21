package com.shortlink.analytics;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;

public record AnalyticsObservation(UUID linkId, UUID ownerId, Instant observedAt,
                                   String countryCode, String botLabel) {
    public static final String BOT_IDENTIFIED = "BOT_IDENTIFIED";
    public static final String NOT_IDENTIFIED_AS_BOT = "NOT_IDENTIFIED_AS_BOT";

    public AnalyticsObservation {
        if (linkId == null || ownerId == null || observedAt == null) {
            throw new IllegalArgumentException("link, owner, and observation time are required");
        }
        if (countryCode == null || !countryCode.matches("[A-Z]{2}")) {
            throw new IllegalArgumentException("country code must be an uppercase ISO alpha-2 code");
        }
        if (!BOT_IDENTIFIED.equals(botLabel) && !NOT_IDENTIFIED_AS_BOT.equals(botLabel)) {
            throw new IllegalArgumentException("unsupported bot label");
        }
    }

    public LocalDate utcDay() {
        return observedAt.atZone(ZoneOffset.UTC).toLocalDate();
    }
}
