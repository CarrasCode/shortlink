package com.shortlink.analytics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.domain.ShortLinkStatus;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;

class RedirectAnalyticsIsolationTest {
    @Test
    void observesOnlyOwnedRedirectsAndSharesStableLinkIdentity() throws Exception {
        AnalyticsAggregateStore store = mock(AnalyticsAggregateStore.class);
        AsyncAnalyticsObserver observer = new AsyncAnalyticsObserver(store, new DefaultBotClassifier(),
                new TransientCountryResolver(false, java.util.Set.of()), 4, true);
        UUID owner = UUID.randomUUID();
        UUID linkId = UUID.randomUUID();
        ShortLink link = link(linkId, owner);

        observer.offer(link, "127.0.0.1", "Mozilla/5.0", null);
        observer.offer(link, "127.0.0.1", "Googlebot/2.1", null);
        observer.offer(link(linkId, null), "127.0.0.1", "Mozilla/5.0", null);

        observer.awaitProcessed(2, 2, TimeUnit.SECONDS);
        verify(store, org.mockito.Mockito.times(2)).record(org.mockito.ArgumentMatchers.argThat(
                observation -> observation.linkId().equals(linkId) && observation.countryCode().equals("ZZ")));
        assertThat(observer.metrics().ineligible()).isEqualTo(1);
        observer.close();
    }

    @Test
    void dropsWhenQueueIsFullAndDoesNotRetryWriteFailures() {
        AnalyticsAggregateStore store = mock(AnalyticsAggregateStore.class);
        when(store.record(org.mockito.ArgumentMatchers.any())).thenThrow(new RuntimeException("database unavailable"));
        AsyncAnalyticsObserver observer = new AsyncAnalyticsObserver(store, new DefaultBotClassifier(),
                new TransientCountryResolver(false, java.util.Set.of()), 1, false);
        ShortLink link = link(UUID.randomUUID(), UUID.randomUUID());

        observer.offer(link, "127.0.0.1", null, null);
        observer.offer(link, "127.0.0.1", null, null);
        observer.processOne();

        verify(store).record(org.mockito.ArgumentMatchers.any());
        assertThat(observer.metrics().queueDrops()).isEqualTo(1);
        assertThat(observer.metrics().writeFailures()).isEqualTo(1);
        observer.close();
    }

    private static ShortLink link(UUID id, UUID owner) {
        return new ShortLink(id, "Ab12cd34", "https://example.com", ShortLinkStatus.ACTIVE,
                Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-02-01T00:00:00Z"), owner);
    }
}
