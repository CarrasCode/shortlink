package com.shortlink.url.infrastructure.configuration;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class OwnerLinkConfigurationTest {
    private final OwnerLinkConfiguration configuration = new OwnerLinkConfiguration();

    @Test void missingOrBlankSecretFailsWithoutFallback() {
        assertThatThrownBy(() -> configuration.ownerLinkCursorCodec(null))
                .hasMessage("SHORTLINK_CURSOR_SECRET must be configured and non-blank");
        assertThatThrownBy(() -> configuration.ownerLinkCursorCodec("  "))
                .hasMessage("SHORTLINK_CURSOR_SECRET must be configured and non-blank");
    }

    @Test void explicitTestSecretBuildsCodec() {
        assertThat(configuration.ownerLinkCursorCodec("explicit-test-secret")).isNotNull();
    }
}
