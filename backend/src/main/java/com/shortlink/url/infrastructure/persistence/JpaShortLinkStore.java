package com.shortlink.url.infrastructure.persistence;

import com.shortlink.url.application.CodeCollision;
import com.shortlink.url.application.LinkStorageFailure;
import com.shortlink.url.application.ShortLinkStore;
import com.shortlink.url.domain.ShortLink;
import java.sql.SQLException;
import java.util.Optional;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class JpaShortLinkStore implements ShortLinkStore {
    private static final String CONSTRAINT = "uk_short_links_code";
    private final ShortLinkJpaRepository repository;

    public JpaShortLinkStore(ShortLinkJpaRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public ShortLink insert(ShortLink link) {
        try {
            return repository.saveAndFlush(new ShortLinkEntity(link)).toDomain();
        } catch (DataIntegrityViolationException failure) {
            if (isCodeCollision(failure)) {
                throw new CodeCollision();
            }
            throw new LinkStorageFailure(failure);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<ShortLink> findByCode(String code) {
        return repository.findByCode(code).map(ShortLinkEntity::toDomain);
    }

    private boolean isCodeCollision(Throwable failure) {
        for (Throwable current = failure; current != null; current = current.getCause()) {
            if (current instanceof SQLException sql
                    && "23505".equals(sql.getSQLState())
                    && sql.getMessage() != null
                    && sql.getMessage().contains(CONSTRAINT)) {
                return true;
            }
        }
        return false;
    }
}
