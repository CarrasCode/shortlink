package com.shortlink.url.application;

import java.time.Duration;
import java.time.Instant;

public enum ExpirationPolicy {
    ONE_DAY(Duration.ofDays(1)),
    SEVEN_DAYS(Duration.ofDays(7)),
    THIRTY_DAYS(Duration.ofDays(30)),
    NINETY_DAYS(Duration.ofDays(90)),
    NEVER(null);

    private final Duration lifetime;

    ExpirationPolicy(Duration lifetime) {
        this.lifetime = lifetime;
    }

    public Instant expiresAt(Instant createdAt) {
        return lifetime == null ? null : createdAt.plus(lifetime);
    }

    public static ExpirationPolicy fromRequestValue(String value) {
        try {
            return valueOf(value);
        } catch (IllegalArgumentException | NullPointerException exception) {
            throw new InvalidExpirationPolicyException();
        }
    }
}
