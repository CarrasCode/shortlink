package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.shortlink.url.application.LinkNotFoundException;
import com.shortlink.url.application.ResolveLinkService;
import com.shortlink.url.application.ShortLinkStore;
import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.domain.ShortLinkStatus;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ShortLinkLifecycleTest {
    private static final Instant NOW = Instant.parse("2026-01-10T00:00:00Z");

    @Test
    void derivesDeletedBeforeExpiredBeforeActive() {
        ShortLink expired = link(NOW.minusSeconds(60), NOW.minusSeconds(1), NOW.minusSeconds(2));
        ShortLink active = link(NOW.minusSeconds(60), NOW.plusSeconds(60), null);
        assertThat(expired.lifecycleStatus(NOW)).isEqualTo(ShortLinkStatus.DELETED);
        assertThat(link(NOW.minusSeconds(60), NOW.minusSeconds(1), null).lifecycleStatus(NOW))
                .isEqualTo(ShortLinkStatus.EXPIRED);
        assertThat(active.lifecycleStatus(NOW)).isEqualTo(ShortLinkStatus.ACTIVE);
        assertThat(link(NOW.minusSeconds(60), null, null).lifecycleStatus(NOW))
                .isEqualTo(ShortLinkStatus.ACTIVE);
    }

    @Test
    void publicResolutionTreatsDeletedAsMissingAndKeepsExpiryImmutable() {
        ShortLinkStore store = mock(ShortLinkStore.class);
        ShortLink deleted = link(NOW.minusSeconds(60), NOW.plusSeconds(60), NOW.minusSeconds(1));
        when(store.findByCode(deleted.code())).thenReturn(Optional.of(deleted));
        ResolveLinkService resolver = new ResolveLinkService(store, Clock.fixed(NOW, ZoneOffset.UTC));
        assertThatThrownBy(() -> resolver.resolve(deleted.code())).isInstanceOf(LinkNotFoundException.class);
        assertThat(deleted.expiresAt()).isEqualTo(NOW.plusSeconds(60));
    }

    @Test
    void permanentLinkContinuesResolving() {
        ShortLinkStore store = mock(ShortLinkStore.class);
        ShortLink permanent = link(NOW.minusSeconds(60), null, null);
        when(store.findByCode(permanent.code())).thenReturn(Optional.of(permanent));

        ShortLink resolved = new ResolveLinkService(store, Clock.fixed(NOW, ZoneOffset.UTC))
                .resolve(permanent.code());

        assertThat(resolved).isEqualTo(permanent);
    }

    private static ShortLink link(Instant created, Instant expires, Instant deletedAt) {
        return new ShortLink(UUID.randomUUID(), "Ab12cd34", "https://example.com", ShortLinkStatus.ACTIVE,
                created, expires, UUID.randomUUID(), deletedAt, deletedAt == null ? null : deletedAt.plusSeconds(30));
    }
}
