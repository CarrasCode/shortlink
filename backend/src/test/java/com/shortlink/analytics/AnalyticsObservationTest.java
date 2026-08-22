package com.shortlink.analytics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class AnalyticsObservationTest {
    @Test
    void acceptsOnlyTheTwoPersistedBotLabelsAndUppercaseCountryCodes() {
        var observation = new AnalyticsObservation(UUID.randomUUID(), UUID.randomUUID(),
                Instant.parse("2026-01-10T23:30:00Z"), "US", AnalyticsObservation.NOT_IDENTIFIED_AS_BOT);

        assertThat(observation.utcDay()).isEqualTo(LocalDate.of(2026, 1, 10));
        assertThat(observation.countryCode()).isEqualTo("US");
        assertThatThrownBy(() -> new AnalyticsObservation(UUID.randomUUID(), UUID.randomUUID(),
                Instant.now(), "us", AnalyticsObservation.BOT_IDENTIFIED))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new AnalyticsObservation(UUID.randomUUID(), UUID.randomUUID(),
                Instant.now(), "USA", AnalyticsObservation.BOT_IDENTIFIED))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void retentionStartsOnTheFirstDayInsideTheTrailingTwelveMonths() {
        assertThat(AnalyticsRetention.start(LocalDate.of(2026, 1, 10)))
                .isEqualTo(LocalDate.of(2025, 1, 11));
    }
}
