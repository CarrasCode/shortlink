package com.shortlink.url.application;
import com.shortlink.url.domain.ShortLinkStatus;
import com.shortlink.reputation.application.ReputationOwnerProjection;
import java.time.Instant;
public record OwnerLinkView(String code, String alias, String shortUrl, String destination, Instant createdAt,
                             Instant expiresAt, ShortLinkStatus status, Instant deletedAt, Instant restoreUntil,
                             ReputationOwnerProjection reputation) {
    public OwnerLinkView(String code, String alias, String shortUrl, String destination, Instant createdAt,
                         Instant expiresAt, ShortLinkStatus status, Instant deletedAt, Instant restoreUntil) {
        this(code, alias, shortUrl, destination, createdAt, expiresAt, status, deletedAt, restoreUntil, null);
    }
}
