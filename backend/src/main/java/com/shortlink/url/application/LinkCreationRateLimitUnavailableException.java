package com.shortlink.url.application;

public class LinkCreationRateLimitUnavailableException extends RuntimeException {
    public LinkCreationRateLimitUnavailableException(Throwable cause) { super("Link creation rate limit is unavailable", cause); }
}
