package com.shortlink.analytics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.shortlink.gateway.TrustedCaddyClientIpResolver;
import java.util.Optional;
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
    void delegatesEnabledCountryResolutionToTrustBoundaryAndRemainsUnknownWithoutGeoIp() {
        TrustedCaddyClientIpResolver clientIps = mock(TrustedCaddyClientIpResolver.class);
        when(clientIps.resolve("10.0.0.5", "203.0.113.10"))
                .thenReturn(Optional.of("203.0.113.10"));
        when(clientIps.resolve("10.0.0.5", "not-an-ip")).thenReturn(Optional.empty());
        TransientCountryResolver resolver = new TransientCountryResolver(true, clientIps);

        assertThat(resolver.resolve("10.0.0.5", "203.0.113.10")).isEqualTo("ZZ");
        assertThat(resolver.resolve("10.0.0.5", "not-an-ip")).isEqualTo("ZZ");
        verify(clientIps).resolve("10.0.0.5", "203.0.113.10");
        verify(clientIps).resolve("10.0.0.5", "not-an-ip");
    }

    @Test
    void disabledCountryResolutionRemainsUnknownWithoutConsultingTrustBoundary() {
        TrustedCaddyClientIpResolver clientIps = mock(TrustedCaddyClientIpResolver.class);
        TransientCountryResolver resolver = new TransientCountryResolver(false, clientIps);

        assertThat(resolver.resolve("10.0.0.5", "203.0.113.10")).isEqualTo("ZZ");
        verifyNoInteractions(clientIps);
    }
}
