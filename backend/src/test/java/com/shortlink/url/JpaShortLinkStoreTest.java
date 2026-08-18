package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.reset;

import com.shortlink.url.application.CodeCollision;
import com.shortlink.url.application.LinkStorageFailure;
import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.domain.ShortLinkStatus;
import com.shortlink.url.infrastructure.persistence.JpaShortLinkStore;
import com.shortlink.url.infrastructure.persistence.ShortLinkJpaRepository;
import java.sql.SQLException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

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
}
