package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

import com.shortlink.url.application.*;
import com.shortlink.url.domain.ShortLinkStatus;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class OwnerLinkManagementServiceTest {
    private static final UUID OWNER = UUID.randomUUID();
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-01-10T00:00:00Z"), ZoneOffset.UTC);

    @Test void validatesAndNormalizesQueryAndBindsCursorToCompleteRequestIdentity() {
        var store = mock(OwnerLinkStore.class);
        var codec = new OwnerLinkCursorCodec("secret");
        var service = new OwnerLinkManagementService(store, codec, CLOCK);
        when(store.list(any(), any(), anyInt(), nullable(String.class), isNull(), any())).thenReturn(new OwnerLinkPage(List.of(), null));
        assertThat(service.list(OWNER, null, 20, null, "  My-Story  ").items()).isEmpty();
        verify(store).list(OWNER, OwnerLinkFilter.ACTIVE, 20, "my-story", null, CLOCK.instant());
        assertThat(service.list(OWNER, null, 20, null, "   ").items()).isEmpty();
        verify(store).list(OWNER, OwnerLinkFilter.ACTIVE, 20, null, null, CLOCK.instant());
        assertThatThrownBy(() -> service.list(OWNER, "bad", 20, null, null)).isInstanceOf(InvalidOwnerLinkQueryException.class);
        assertThatThrownBy(() -> service.list(OWNER, "active", 101, null, null)).isInstanceOf(InvalidOwnerLinkQueryException.class);
        assertThatThrownBy(() -> service.list(OWNER, "active", 20, null, "x".repeat(201))).isInstanceOf(InvalidOwnerLinkQueryException.class);
        String cursor = codec.encode(UUID.randomUUID(), OwnerLinkFilter.ACTIVE, 20, Instant.now(), UUID.randomUUID());
        assertThatThrownBy(() -> service.list(OWNER, "active", 20, cursor, null)).isInstanceOf(InvalidOwnerLinkCursorException.class);
        String searched = codec.encode(OWNER, OwnerLinkFilter.ACTIVE, 20, "first", Instant.now(), UUID.randomUUID());
        assertThatThrownBy(() -> service.list(OWNER, "active", 20, searched, "second")).isInstanceOf(InvalidOwnerLinkCursorException.class);
    }

    @Test void delegatesOwnerOnlyLifecycleAndPreservesSemanticOutcomes() {
        var store = mock(OwnerLinkStore.class);
        var service = new OwnerLinkManagementService(store, new OwnerLinkCursorCodec("secret"), CLOCK);
        when(store.delete(OWNER, "Ab12cd34", CLOCK.instant())).thenReturn(true);
        when(store.restore(OWNER, "Ab12cd34", CLOCK.instant())).thenReturn(OwnerLinkStore.RestoreResult.RESTORED);
        service.delete(OWNER, "Ab12cd34"); service.restore(OWNER, "Ab12cd34");
        verify(store).delete(OWNER, "Ab12cd34", CLOCK.instant());
        verify(store).restore(OWNER, "Ab12cd34", CLOCK.instant());
        when(store.restore(OWNER, "gone", CLOCK.instant())).thenReturn(OwnerLinkStore.RestoreResult.NOT_FOUND);
        assertThatThrownBy(() -> service.restore(OWNER, "gone")).isInstanceOf(OwnerLinkNotFoundException.class);
        when(store.restore(OWNER, "old", CLOCK.instant())).thenReturn(OwnerLinkStore.RestoreResult.EXPIRED);
        assertThatThrownBy(() -> service.restore(OWNER, "old")).isInstanceOf(OwnerLinkRestoreExpiredException.class);
    }
}
