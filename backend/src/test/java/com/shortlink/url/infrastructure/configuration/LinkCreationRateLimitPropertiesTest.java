package com.shortlink.url.infrastructure.configuration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import org.junit.jupiter.api.Test;

class LinkCreationRateLimitPropertiesTest {
    private static final String SECRET = "a".repeat(32);
    private static final LinkCreationRateLimitProperties.Limits ANONYMOUS = new LinkCreationRateLimitProperties.Limits(5, 50);
    private static final LinkCreationRateLimitProperties.Limits OWNER = new LinkCreationRateLimitProperties.Limits(20, 500);
    private static final LinkCreationRateLimitProperties.Limits OWNER_IP = new LinkCreationRateLimitProperties.Limits(100, 5_000);

    @Test
    void acceptsTheContractualDefaultsAndExposesAllOverrides() {
        var properties = valid(SECRET);

        assertThat(properties.ipHmacSecret()).isEqualTo(SECRET);
        assertThat(properties.anonymous()).isEqualTo(ANONYMOUS);
        assertThat(properties.owner()).isEqualTo(OWNER);
        assertThat(properties.ownerIp()).isEqualTo(OWNER_IP);
        assertThat(properties.minuteWindow()).isEqualTo(Duration.ofMinutes(1));
        assertThat(properties.dayWindow()).isEqualTo(Duration.ofDays(1));
        assertThat(properties.cleanupAge()).isEqualTo(Duration.ofHours(48));
        assertThat(properties.cleanupInterval()).isEqualTo(Duration.ofHours(1));
        assertThat(properties.cleanupBatchSize()).isEqualTo(500);
    }

    @Test
    void rejectsMissingShortOrInvalidSecretsWithoutAUsableDefault() {
        for (String secret : new String[]{null, "", " ", "a".repeat(31)}) {
            assertThatThrownBy(() -> valid(secret))
                    .isInstanceOf(IllegalArgumentException.class)
                    .hasMessageContaining("ip-hmac-secret");
        }
    }

    @Test
    void rejectsInvalidRatesWindowsAndCleanupSettings() {
        assertThatThrownBy(() -> new LinkCreationRateLimitProperties(
                SECRET, new LinkCreationRateLimitProperties.Limits(0, 50), OWNER, OWNER_IP,
                Duration.ofMinutes(1), Duration.ofDays(1), Duration.ofHours(48), Duration.ofHours(1), 500))
                .hasMessageContaining("anonymous rates");
        assertThatThrownBy(() -> new LinkCreationRateLimitProperties(
                SECRET, ANONYMOUS, OWNER, OWNER_IP,
                Duration.ofSeconds(30), Duration.ofDays(1), Duration.ofHours(48), Duration.ofHours(1), 500))
                .hasMessageContaining("minute-window");
        assertThatThrownBy(() -> new LinkCreationRateLimitProperties(
                SECRET, ANONYMOUS, OWNER, OWNER_IP,
                Duration.ofMinutes(1), Duration.ofDays(1), Duration.ofHours(48), Duration.ofHours(1), 0))
                .hasMessageContaining("cleanup-batch-size");
    }

    private static LinkCreationRateLimitProperties valid(String secret) {
        return new LinkCreationRateLimitProperties(secret, ANONYMOUS, OWNER, OWNER_IP,
                Duration.ofMinutes(1), Duration.ofDays(1), Duration.ofHours(48), Duration.ofHours(1), 500);
    }
}
