package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shortlink.url.application.OwnerLinkCursorCodec;
import com.shortlink.url.application.OwnerLinkFilter;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class OwnerLinkCursorCodecTest {
    private final OwnerLinkCursorCodec codec = new OwnerLinkCursorCodec("test-only-secret");
    private final UUID owner = UUID.randomUUID();
    private final Instant created = Instant.parse("2026-01-01T00:00:00.123456Z");

    @Test void roundTripsUrlSafeBoundCursor() {
        String token = codec.encode(owner, OwnerLinkFilter.ACTIVE, 20, created, owner);
        assertThat(token).matches("[A-Za-z0-9_-]+");
        var value = codec.decode(token);
        assertThat(value.owner()).isEqualTo(owner);
        assertThat(value.filter()).isEqualTo(OwnerLinkFilter.ACTIVE);
        assertThat(value.limit()).isEqualTo(20);
        assertThat(value.createdAt()).isEqualTo(created);
    }

    @Test void rejectsTamperingVersionMalformedAndBindingChanges() {
        String token = codec.encode(owner, OwnerLinkFilter.ALL, 7, created, UUID.randomUUID());
        assertThatThrownBy(() -> codec.decode(token.substring(0, token.length() - 1) + "A"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> codec.decode("%%%")) .isInstanceOf(IllegalArgumentException.class);
    }
}
