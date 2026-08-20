package com.shortlink.url.infrastructure.persistence;

import com.shortlink.url.application.*;
import com.shortlink.url.domain.ShortLink;
import java.sql.SQLException;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class JpaShortLinkStore implements ShortLinkStore {
    private static final String CODE_CONSTRAINT = "uk_short_links_code";
    private static final String GENERATED_CONSTRAINT = "uk_short_link_generated_canonical";
    private static final String ALIAS_CONSTRAINT = "uk_short_link_alias_canonical";
    private static final Pattern UNIQUE_CONSTRAINT = Pattern.compile("unique constraint \\\"([^\\\"]+)\\\"");
    private final ShortLinkJpaRepository repository;

    public JpaShortLinkStore(ShortLinkJpaRepository repository) {
        this.repository = repository;
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public ShortLink insert(ShortLink link) {
        try {
            return repository.saveAndFlush(new ShortLinkEntity(link)).toDomain();
        } catch (org.springframework.dao.DataAccessException failure) {
            String constraint = uniqueConstraint(failure);
            if (CODE_CONSTRAINT.equals(constraint) || GENERATED_CONSTRAINT.equals(constraint)) {
                throw new CodeCollision();
            }
            if (ALIAS_CONSTRAINT.equals(constraint)) throw new AliasCanonicalConflictException();
            if (link.aliasCanonical() != null) {
                if (failure instanceof TransientDataAccessException
                        || failure instanceof DataAccessResourceFailureException) {
                    throw new AliasPersistenceUnavailableException(failure);
                }
                throw new AliasPersistenceFailureException(failure);
            }
            throw new LinkStorageFailure(failure);
        }
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<ShortLink> findByCode(String code) {
        return repository.findByCode(code).map(ShortLinkEntity::toDomain);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<ShortLink> findByAliasCanonical(String canonicalAlias) {
        return repository.findByAliasCanonical(canonicalAlias).map(ShortLinkEntity::toDomain);
    }

    private String uniqueConstraint(Throwable failure) {
        for (Throwable current = failure; current != null; current = current.getCause()) {
            if (current instanceof SQLException sql
                    && "23505".equals(sql.getSQLState())) {
                Matcher matcher = UNIQUE_CONSTRAINT.matcher(sql.getMessage() == null ? "" : sql.getMessage());
                if (matcher.find()) return matcher.group(1);
            }
        }
        return null;
    }
}
