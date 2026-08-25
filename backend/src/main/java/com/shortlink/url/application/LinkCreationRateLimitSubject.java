package com.shortlink.url.application;

import java.util.UUID;

public record LinkCreationRateLimitSubject(UUID ownerId, String effectiveIpHmac) {
    public LinkCreationRateLimitSubject {
        if (ownerId == null && (effectiveIpHmac == null || effectiveIpHmac.isBlank())) {
            throw new IllegalArgumentException("a rate-limit subject requires an identity");
        }
    }
}
