package com.shortlink.url.infrastructure.http;

import java.time.Instant;

public record CreateLinkResponse(String code, Instant expiresAt, String alias, String publicUrl) { }
