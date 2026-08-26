package com.shortlink.analytics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class OwnerAnalyticsServiceTest {
    private final UUID owner = UUID.randomUUID();
    private final UUID link = UUID.randomUUID();
    private final Clock clock = Clock.fixed(Instant.parse("2026-01-10T12:00:00Z"), ZoneOffset.UTC);

    @Test
    void buildsRetainedZeroFilledSeriesAndKeepsEveryCountryBelowTheTopFiveLimit() {
        var rows = List.of(
                new AnalyticsDailyRow(LocalDate.of(2026, 1, 10), "US", AnalyticsObservation.BOT_IDENTIFIED, 5),
                new AnalyticsDailyRow(LocalDate.of(2026, 1, 10), "CA", AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 3),
                new AnalyticsDailyRow(LocalDate.of(2026, 1, 8), "ZZ", AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 2));
        var reader = mock(AnalyticsAggregateReader.class);
        when(reader.read(eq(link), any(), eq(LocalDate.of(2026, 1, 10))))
                .thenReturn(new AnalyticsReadSnapshot(10, rows, Instant.parse("2026-01-10T11:58:00Z")));

        var result = new OwnerAnalyticsService(reader, (ownerId, code) -> Optional.of(link), clock)
                .read(owner, "Ab12");

        assertThat(result.lifetimeTotal()).isEqualTo(10);
        assertThat(result.daily()).hasSize(365).anySatisfy(row -> {
            assertThat(row.date()).isEqualTo(LocalDate.of(2026, 1, 9));
            assertThat(row.count()).isZero();
        });
        assertThat(result.countries()).containsEntry("US", 5L).containsEntry("CA", 3L)
                .containsEntry("Unknown", 2L).doesNotContainKey("Other");
        assertThat(result.botTotals()).containsEntry(AnalyticsObservation.BOT_IDENTIFIED, 5L)
                .containsEntry(AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 5L);
        assertThat(result.retentionStart()).isEqualTo(LocalDate.of(2025, 1, 11));
        assertThat(result.stale()).isFalse();
    }

    @Test
    void aggregatesAllOwnerLinksWithTheSamePrivacyAndZeroFillRules() {
        var reader = mock(AnalyticsAggregateReader.class);
        when(reader.readOwner(owner, LocalDate.of(2025, 1, 11), LocalDate.of(2026, 1, 10)))
                .thenReturn(new AnalyticsReadSnapshot(14, List.of(
                        new AnalyticsDailyRow(LocalDate.of(2026, 1, 10), "US",
                                AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 8),
                        new AnalyticsDailyRow(LocalDate.of(2026, 1, 8), "AR",
                                AnalyticsObservation.BOT_IDENTIFIED, 4),
                        new AnalyticsDailyRow(LocalDate.of(2026, 1, 8), "ZZ",
                                AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 2)),
                        Instant.parse("2026-01-10T11:59:00Z")));

        var result = new OwnerAnalyticsService(reader, mock(AnalyticsOwnerLinkReader.class), clock)
                .readOwner(owner);

        assertThat(result.lifetimeTotal()).isEqualTo(14);
        assertThat(result.daily()).hasSize(365).anySatisfy(day -> {
            assertThat(day.date()).isEqualTo(LocalDate.of(2026, 1, 9));
            assertThat(day.count()).isZero();
        });
        assertThat(result.countries()).containsEntry("US", 8L)
                .containsEntry("AR", 4L).containsEntry("Unknown", 2L).doesNotContainKey("Other");
        assertThat(result.botTotals()).containsEntry(AnalyticsObservation.BOT_IDENTIFIED, 4L)
                .containsEntry(AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 10L);
        verify(reader).readOwner(owner, LocalDate.of(2025, 1, 11), LocalDate.of(2026, 1, 10));
        verify(reader, never()).read(any(), any(), any());
    }

    @Test
    void keepsTheTopFiveCountriesByVisitsAndGroupsTheRestIntoOther() {
        var rows = List.of(
                new AnalyticsDailyRow(LocalDate.of(2026, 1, 10), "US", AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 10),
                new AnalyticsDailyRow(LocalDate.of(2026, 1, 10), "DE", AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 8),
                new AnalyticsDailyRow(LocalDate.of(2026, 1, 10), "FR", AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 6),
                new AnalyticsDailyRow(LocalDate.of(2026, 1, 10), "ES", AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 2),
                new AnalyticsDailyRow(LocalDate.of(2026, 1, 10), "AR", AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 2),
                new AnalyticsDailyRow(LocalDate.of(2026, 1, 10), "BR", AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 1),
                new AnalyticsDailyRow(LocalDate.of(2026, 1, 10), "ZZ", AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 3));
        var reader = mock(AnalyticsAggregateReader.class);
        when(reader.read(eq(link), any(), eq(LocalDate.of(2026, 1, 10))))
                .thenReturn(new AnalyticsReadSnapshot(32, rows, Instant.parse("2026-01-10T11:58:00Z")));

        var result = new OwnerAnalyticsService(reader, (ownerId, code) -> Optional.of(link), clock)
                .read(owner, "Ab12");

        // AR wins the 2-2 tie over ES by country code, so both still fit in the top five.
        assertThat(result.countries()).containsOnly(
                Map.entry("US", 10L), Map.entry("DE", 8L), Map.entry("FR", 6L),
                Map.entry("AR", 2L), Map.entry("ES", 2L),
                Map.entry("Other", 1L), Map.entry("Unknown", 3L));
    }

    @Test
    void returnsAnEmptyOwnerSummaryWithoutInventingDimensions() {
        var reader = mock(AnalyticsAggregateReader.class);
        when(reader.readOwner(any(), any(), any())).thenReturn(new AnalyticsReadSnapshot(0, List.of(), null));

        var result = new OwnerAnalyticsService(reader, mock(AnalyticsOwnerLinkReader.class), clock)
                .readOwner(owner);

        assertThat(result.lifetimeTotal()).isZero();
        assertThat(result.daily()).hasSize(365).allSatisfy(day -> assertThat(day.count()).isZero());
        assertThat(result.countries()).isEmpty();
        assertThat(result.botTotals()).hasSize(2)
                .containsEntry(AnalyticsObservation.BOT_IDENTIFIED, 0L)
                .containsEntry(AnalyticsObservation.NOT_IDENTIFIED_AS_BOT, 0L);
        assertThat(result.stale()).isFalse();
    }

    @Test
    void hidesForeignUnownedAndUnverifiedLinksAndMarksOldDataStale() {
        var links = mock(AnalyticsOwnerLinkReader.class);
        when(links.find(owner, "foreign")).thenReturn(Optional.empty());
        var service = new OwnerAnalyticsService(mock(AnalyticsAggregateReader.class), links, clock);
        assertThatThrownBy(() -> service.read(owner, "foreign")).isInstanceOf(AnalyticsNotFoundException.class);

        var reader = mock(AnalyticsAggregateReader.class);
        when(reader.read(eq(link), any(), any())).thenReturn(new AnalyticsReadSnapshot(0, List.of(),
                Instant.parse("2026-01-10T11:00:00Z")));
        var result = new OwnerAnalyticsService(reader, (id, code) -> Optional.of(link), clock).read(owner, "code");
        assertThat(result.stale()).isTrue();
    }

    @Test
    void convertsReadFailuresToGenericUnavailableError() {
        var reader = mock(AnalyticsAggregateReader.class);
        when(reader.read(any(), any(), any())).thenThrow(new RuntimeException("database detail"));
        assertThatThrownBy(() -> new OwnerAnalyticsService(reader, (id, code) -> Optional.of(link), clock)
                .read(owner, "code")).isInstanceOf(AnalyticsReadUnavailableException.class)
                .hasMessage("Analytics are temporarily unavailable");
        when(reader.readOwner(any(), any(), any())).thenThrow(new RuntimeException("database detail"));
        assertThatThrownBy(() -> new OwnerAnalyticsService(reader, mock(AnalyticsOwnerLinkReader.class), clock)
                .readOwner(owner)).isInstanceOf(AnalyticsReadUnavailableException.class)
                .hasMessage("Analytics are temporarily unavailable");
    }
}
