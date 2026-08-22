package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.reset;

import com.shortlink.url.application.CodeCollision;
import com.shortlink.url.application.LinkStorageFailure;
import com.shortlink.url.application.AliasCanonicalConflictException;
import com.shortlink.url.application.AliasPersistenceFailureException;
import com.shortlink.url.application.AliasPersistenceUnavailableException;
import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.domain.ShortLinkStatus;
import com.shortlink.url.infrastructure.persistence.JpaShortLinkStore;
import com.shortlink.url.infrastructure.persistence.ShortLinkJpaRepository;
import java.sql.SQLException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DataAccessResourceFailureException;

class JpaShortLinkStoreTest {
    @Test
    void retriesOnlyTheExactlyReportedCodeConstraint() {
        ShortLinkJpaRepository repository = mock(ShortLinkJpaRepository.class);
        JpaShortLinkStore store = new JpaShortLinkStore(repository);
        SQLException exact = new SQLException("duplicate key value violates unique constraint \"uk_short_links_code\"",
                "23505");
        SQLException extra = new SQLException("duplicate key value violates unique constraint \"uk_short_links_code_extra\"",
                "23505");
        ShortLink link = new ShortLink(UUID.randomUUID(), "Ab12cd34", "https://example.com",
                ShortLinkStatus.ACTIVE, Instant.now(), Instant.now().plusSeconds(60));
        when(repository.saveAndFlush(org.mockito.ArgumentMatchers.any())).thenThrow(
                new DataIntegrityViolationException("failure", exact));
        assertThatThrownBy(() -> store.insert(link)).isInstanceOf(CodeCollision.class);

        reset(repository);
        when(repository.saveAndFlush(org.mockito.ArgumentMatchers.any())).thenThrow(
                new DataIntegrityViolationException("failure", extra));
        assertThatThrownBy(() -> store.insert(link)).isInstanceOf(LinkStorageFailure.class);
    }

    @Test
    void classifiesAliasConflictAvailabilityAndUnknownPersistenceFailures() {
        ShortLinkJpaRepository repository = mock(ShortLinkJpaRepository.class);
        JpaShortLinkStore store = new JpaShortLinkStore(repository);
        Instant now = Instant.now();
        ShortLink link = new ShortLink(UUID.randomUUID(), "Ab12cd34", "https://example.com",
                ShortLinkStatus.ACTIVE, now, now.plusSeconds(60), UUID.randomUUID(), null, null,
                "My-Story", "my-story");
        SQLException conflict = new SQLException(
                "duplicate key value violates unique constraint \"uk_short_link_alias_canonical\"", "23505");
        when(repository.saveAndFlush(org.mockito.ArgumentMatchers.any())).thenThrow(
                new DataIntegrityViolationException("failure", conflict));
        assertThatThrownBy(() -> store.insert(link)).isInstanceOf(AliasCanonicalConflictException.class);

        reset(repository);
        when(repository.saveAndFlush(org.mockito.ArgumentMatchers.any())).thenThrow(
                new DataAccessResourceFailureException("offline"));
        assertThatThrownBy(() -> store.insert(link)).isInstanceOf(AliasPersistenceUnavailableException.class);

        reset(repository);
        when(repository.saveAndFlush(org.mockito.ArgumentMatchers.any())).thenThrow(
                new DataIntegrityViolationException("unknown"));
        assertThatThrownBy(() -> store.insert(link)).isInstanceOf(AliasPersistenceFailureException.class);
    }
}
