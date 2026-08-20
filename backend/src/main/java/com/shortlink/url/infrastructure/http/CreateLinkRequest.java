package com.shortlink.url.infrastructure.http;

public record CreateLinkRequest(String destination, String alias) {
    public CreateLinkRequest(String destination) { this(destination, null); }
}
