package com.shortlink.url.infrastructure.persistence;

import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.domain.ShortLinkStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "short_links")
public class ShortLinkEntity {
    @Id
    private UUID id;
    @Column(nullable = false, length = 8)
    private String code;
    @Column(nullable = false, columnDefinition = "text")
    private String destination;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private ShortLinkStatus status;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;
    @Column(name = "owner_id")
    private UUID ownerId;
    @Column(name = "deleted_at")
    private Instant deletedAt;
    @Column(name = "restore_until")
    private Instant restoreUntil;

    protected ShortLinkEntity() { }

    public ShortLinkEntity(ShortLink link) {
        this.id = link.id();
        this.code = link.code();
        this.destination = link.destination();
        this.status = link.status();
        this.createdAt = link.createdAt();
        this.expiresAt = link.expiresAt();
        this.ownerId = link.ownerId();
        this.deletedAt = link.deletedAt();
        this.restoreUntil = link.restoreUntil();
    }

    public ShortLink toDomain() {
        return new ShortLink(id, code, destination, status, createdAt, expiresAt, ownerId, deletedAt, restoreUntil);
    }
}
