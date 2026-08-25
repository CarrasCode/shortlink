package com.shortlink.url.application;

public class LinkCreationRateLimitedException extends RuntimeException {
    private final long retryAfterSeconds;
    public LinkCreationRateLimitedException(long retryAfterSeconds) {
        super("Link creation rate limit exceeded");
        this.retryAfterSeconds = retryAfterSeconds;
    }
    public long retryAfterSeconds() { return retryAfterSeconds; }
}
