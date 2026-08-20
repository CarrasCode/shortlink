package com.shortlink.url.application;
import com.shortlink.url.domain.ShortLinkStatus;
import java.time.Instant;
public record OwnerLinkView(String code, String shortUrl, String destination, Instant createdAt,
                            Instant expiresAt, ShortLinkStatus status, Instant deletedAt, Instant restoreUntil) { }
