package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.*;

import com.shortlink.url.application.*;
import com.shortlink.url.infrastructure.configuration.LinkCreationRateLimitProperties;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class LinkCreationRateLimitServiceTest {
    private static final String SECRET = "a".repeat(32);
    private final LinkCreationRateLimitProperties properties = new LinkCreationRateLimitProperties(SECRET,
            new LinkCreationRateLimitProperties.Limits(5, 50), new LinkCreationRateLimitProperties.Limits(20, 500),
            new LinkCreationRateLimitProperties.Limits(100, 5_000), Duration.ofMinutes(1), Duration.ofDays(1),
            Duration.ofHours(48), Duration.ofHours(1), 500);

    @Test
    void anonymousUsesOnlyIpMinuteAndDayBuckets() {
        var store = mock(LinkCreationRateLimitStore.class);
        when(store.consume(anyList())).thenReturn(new LinkCreationRateLimitDecision(true, 0));
        new LinkCreationRateLimitService(store, properties).enforce(null, "203.0.113.7");
        var buckets = capture(store);
        assertThat(buckets).extracting(LinkCreationRateLimitStore.Bucket::kind).containsExactly("EFFECTIVE_IP", "EFFECTIVE_IP");
        assertThat(buckets).extracting(LinkCreationRateLimitStore.Bucket::limit).containsExactly(5, 50);
        assertThat(buckets.get(0).key()).startsWith("v1:").doesNotContain("203.0.113.7");
    }

    @Test
    void ownerUsesOwnerAndIndependentIpPairs() {
        var store = mock(LinkCreationRateLimitStore.class);
        when(store.consume(anyList())).thenReturn(new LinkCreationRateLimitDecision(true, 0));
        UUID owner = UUID.randomUUID();
        new LinkCreationRateLimitService(store, properties).enforce(owner, "203.0.113.7");
        var buckets = capture(store);
        assertThat(buckets).extracting(LinkCreationRateLimitStore.Bucket::kind)
                .containsExactly("OWNER", "OWNER", "EFFECTIVE_IP", "EFFECTIVE_IP");
        assertThat(buckets).extracting(LinkCreationRateLimitStore.Bucket::limit).containsExactly(20, 500, 100, 5_000);
        assertThat(buckets.get(0).key()).isEqualTo(owner.toString());
    }

    @Test
    void denialRaisesMaximumRetryAndDoesNotExposeBuckets() {
        var store = mock(LinkCreationRateLimitStore.class);
        when(store.consume(anyList())).thenReturn(new LinkCreationRateLimitDecision(false, 9));
        assertThatThrownBy(() -> new LinkCreationRateLimitService(store, properties).enforce(null, "198.51.100.2"))
                .isInstanceOf(LinkCreationRateLimitedException.class).hasMessage("Link creation rate limit exceeded")
                .hasFieldOrPropertyWithValue("retryAfterSeconds", 9L);
        verify(store).consume(anyList());
    }

    @Test
    void cleanupUsesConfiguredBound() {
        var store = mock(LinkCreationRateLimitStore.class);
        when(store.purge(Duration.ofHours(48), 500)).thenReturn(3);
        assertThat(new LinkCreationRateLimitService(store, properties).cleanup()).isEqualTo(3);
        verify(store).purge(Duration.ofHours(48), 500);
    }

    @SuppressWarnings("unchecked")
    private static List<LinkCreationRateLimitStore.Bucket> capture(LinkCreationRateLimitStore store) {
        var capture = org.mockito.ArgumentCaptor.forClass(List.class);
        verify(store).consume(capture.capture());
        return capture.getValue();
    }
}
