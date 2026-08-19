package com.shortlink.url.domain;

import java.time.Instant;
import java.util.UUID;

public record ShortLink(UUID id, String code, String destination, ShortLinkStatus status,
                        Instant createdAt, Instant expiresAt, UUID ownerId) {
    public ShortLink(UUID id, String code, String destination, ShortLinkStatus status,
                     Instant createdAt, Instant expiresAt) {
        this(id, code, destination, status, createdAt, expiresAt, null);
    }

    public boolean isExpired(Instant now) {
        return !now.isBefore(expiresAt);
    }
}
