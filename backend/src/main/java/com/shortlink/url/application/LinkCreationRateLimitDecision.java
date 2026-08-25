package com.shortlink.url.application;

public record LinkCreationRateLimitDecision(boolean allowed, long retryAfterSeconds) {
    public LinkCreationRateLimitDecision {
        if (retryAfterSeconds < 0) throw new IllegalArgumentException("retry-after must be non-negative");
    }
}
