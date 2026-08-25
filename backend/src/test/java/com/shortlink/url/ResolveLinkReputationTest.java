package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.shortlink.reputation.application.ReputationReviewStore;
import com.shortlink.reputation.domain.ReputationReview;
import com.shortlink.reputation.domain.ReputationStatus;
import com.shortlink.url.application.LinkNotFoundException;
import com.shortlink.url.application.ResolveLinkService;
import com.shortlink.url.application.ShortLinkStore;
import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.domain.ShortLinkStatus;
import com.shortlink.reputation.infrastructure.configuration.ReputationProperties;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ResolveLinkReputationTest {
    @Test
    void enforcedBlockedLinkIsGenericNotFoundButObserveOnlyStillResolves() {
        Instant now = Instant.parse("2026-01-10T00:00:00Z");
        ShortLinkStore links = mock(ShortLinkStore.class);
        ReputationReviewStore reviews = mock(ReputationReviewStore.class);
        ShortLink link = new ShortLink(UUID.randomUUID(), "Ab12cd34", "https://example.test", ShortLinkStatus.ACTIVE,
                now.minusSeconds(60), now.plusSeconds(60));
        when(links.findByCode(link.code())).thenReturn(Optional.of(link));
        when(reviews.findByLinkId(link.id())).thenReturn(Optional.of(new ReputationReview(link.id(), ReputationStatus.BLOCKED,
                com.shortlink.reputation.domain.ReputationMatch.MALWARE, 1, now.minusSeconds(10), now.minusSeconds(1),
                now.plusSeconds(3600), null, null)));

        var enforced = new ResolveLinkService(links, Clock.fixed(now, ZoneOffset.UTC), reviews, enabled(true, true));
        assertThatThrownBy(() -> enforced.resolve(link.code())).isInstanceOf(LinkNotFoundException.class);
        var observeOnly = new ResolveLinkService(links, Clock.fixed(now, ZoneOffset.UTC), reviews, enabled(false, false));
        observeOnly.resolve(link.code());
    }

    @Test
    void enforcementFlagCannotBlockBeforeEvidenceGate() {
        Instant now = Instant.parse("2026-01-10T00:00:00Z");
        ShortLinkStore links = mock(ShortLinkStore.class);
        ReputationReviewStore reviews = mock(ReputationReviewStore.class);
        ShortLink link = new ShortLink(UUID.randomUUID(), "Ab12cd34", "https://example.test", ShortLinkStatus.ACTIVE,
                now.minusSeconds(60), now.plusSeconds(60));
        when(links.findByCode(link.code())).thenReturn(Optional.of(link));
        when(reviews.findByLinkId(link.id())).thenReturn(Optional.of(new ReputationReview(link.id(), ReputationStatus.BLOCKED,
                com.shortlink.reputation.domain.ReputationMatch.MALWARE, 1, now.minusSeconds(10), now.minusSeconds(1),
                now.plusSeconds(3600), null, null)));
        new ResolveLinkService(links, Clock.fixed(now, ZoneOffset.UTC), reviews, enabled(true, false)).resolve(link.code());
    }

    private static ReputationProperties enabled(boolean enforcement, boolean evidenceReady) {
        return new ReputationProperties(true, true, enforcement, true, true, true, true, true,
                java.time.Duration.ofHours(24), true, true, true, "https://webrisk.googleapis.com", "key", true, evidenceReady);
    }
}
