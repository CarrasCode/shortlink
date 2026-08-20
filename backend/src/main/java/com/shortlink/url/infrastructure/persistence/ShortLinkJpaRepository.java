package com.shortlink.url.infrastructure.persistence;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShortLinkJpaRepository extends JpaRepository<ShortLinkEntity, UUID> {
    Optional<ShortLinkEntity> findByCode(String code);
    Optional<ShortLinkEntity> findByAliasCanonical(String aliasCanonical);
}
