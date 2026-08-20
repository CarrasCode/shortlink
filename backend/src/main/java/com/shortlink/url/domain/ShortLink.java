package com.shortlink.url.domain;

import java.time.Instant;
import java.util.UUID;

public record ShortLink(UUID id, String code, String destination, ShortLinkStatus status,
                        Instant createdAt, Instant expiresAt, UUID ownerId,
                        Instant deletedAt, Instant restoreUntil) {
    public ShortLink(UUID id, String code, String destination, ShortLinkStatus status,
                     Instant createdAt, Instant expiresAt) {
        this(id, code, destination, status, createdAt, expiresAt, null);
    }

    public ShortLink(UUID id, String code, String destination, ShortLinkStatus status,
                     Instant createdAt, Instant expiresAt, UUID ownerId) {
        this(id, code, destination, status, createdAt, expiresAt, ownerId, null, null);
    }

    public ShortLinkStatus lifecycleStatus(Instant now) {
        if (deletedAt != null) return ShortLinkStatus.DELETED;
        return isExpired(now) ? ShortLinkStatus.EXPIRED : ShortLinkStatus.ACTIVE;
    }

    public boolean isExpired(Instant now) {
        return !now.isBefore(expiresAt);
    }
}
