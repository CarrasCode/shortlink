package com.shortlink.analytics;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Set;
import org.junit.jupiter.api.Test;

class TransientMetadataTest {
    @Test
    void usesOnlyBinaryBotLabelsWithoutCallingOrdinaryTrafficHuman() {
        DefaultBotClassifier classifier = new DefaultBotClassifier();

        assertThat(classifier.classify("Googlebot/2.1")).isEqualTo(AnalyticsObservation.BOT_IDENTIFIED);
        assertThat(classifier.classify("Mozilla/5.0")).isEqualTo(AnalyticsObservation.NOT_IDENTIFIED_AS_BOT);
        assertThat(classifier.classify(null)).isEqualTo(AnalyticsObservation.NOT_IDENTIFIED_AS_BOT);
        assertThat(classifier.classify("\u0000bad")).isEqualTo(AnalyticsObservation.NOT_IDENTIFIED_AS_BOT);
    }

    @Test
    void acceptsClientIpOnlyFromTrustedPeersAndRemainsUnknownWhenDisabledOrUnavailable() {
        TransientCountryResolver resolver = new TransientCountryResolver(true, Set.of("10.0.0.5"));

        assertThat(resolver.resolve("10.0.0.5", "203.0.113.10")).isEqualTo("ZZ");
        assertThat(resolver.resolve("10.0.0.5", "not-an-ip")).isEqualTo("ZZ");
        assertThat(resolver.resolve("192.0.2.1", "203.0.113.10")).isEqualTo("ZZ");
        assertThat(new TransientCountryResolver(false, Set.of("10.0.0.5"))
                .resolve("10.0.0.5", "203.0.113.10")).isEqualTo("ZZ");
    }
}
