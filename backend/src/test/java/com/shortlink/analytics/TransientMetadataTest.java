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
    void resolvesTrustedIpv4AndIpv6AndNormalizesValidIso() throws Exception {
        TrustedCaddyClientIpResolver clientIps = mock(TrustedCaddyClientIpResolver.class);
        CountryLookup lookup = mock(CountryLookup.class);
        when(clientIps.resolve("10.0.0.5", "81.2.69.160")).thenReturn(Optional.of("81.2.69.160"));
        when(clientIps.resolve("10.0.0.5", "2001:218::1")).thenReturn(Optional.of("2001:218:0:0:0:0:0:1"));
        when(lookup.countryCode("81.2.69.160")).thenReturn(Optional.of("gb"));
        when(lookup.countryCode("2001:218:0:0:0:0:0:1")).thenReturn(Optional.of("JP"));
        TransientCountryResolver resolver = new TransientCountryResolver(true, clientIps, lookup);

        assertThat(resolver.resolve("10.0.0.5", "81.2.69.160")).isEqualTo("GB");
        assertThat(resolver.resolve("10.0.0.5", "2001:218::1")).isEqualTo("JP");
    }

    @Test
    void disabledCountryResolutionDoesNotAccessTrustOrLookup() {
        TrustedCaddyClientIpResolver clientIps = mock(TrustedCaddyClientIpResolver.class);
        CountryLookup lookup = mock(CountryLookup.class);
        TransientCountryResolver resolver = new TransientCountryResolver(false, clientIps, lookup);

        assertThat(resolver.resolve("10.0.0.5", "203.0.113.10")).isEqualTo("ZZ");
        verifyNoInteractions(clientIps);
        verifyNoInteractions(lookup);
    }

    @Test
    void rejectsUntrustedOrMalformedInputWithoutLookup() {
        TrustedCaddyClientIpResolver clientIps = mock(TrustedCaddyClientIpResolver.class);
        CountryLookup lookup = mock(CountryLookup.class);
        when(clientIps.resolve("untrusted", "81.2.69.160")).thenReturn(Optional.empty());
        when(clientIps.resolve("10.0.0.5", "hostname.example")).thenReturn(Optional.empty());
        TransientCountryResolver resolver = new TransientCountryResolver(true, clientIps, lookup);

        assertThat(resolver.resolve("untrusted", "81.2.69.160")).isEqualTo("ZZ");
        assertThat(resolver.resolve("10.0.0.5", "hostname.example")).isEqualTo("ZZ");
        verifyNoInteractions(lookup);
    }

    @Test
    void lookupMissInvalidIsoAndFailureRemainUnknown() throws Exception {
        TrustedCaddyClientIpResolver clientIps = mock(TrustedCaddyClientIpResolver.class);
        CountryLookup lookup = mock(CountryLookup.class);
        when(clientIps.resolve("peer", "miss")).thenReturn(Optional.of("8.8.8.8"));
        when(clientIps.resolve("peer", "invalid")).thenReturn(Optional.of("9.9.9.9"));
        when(clientIps.resolve("peer", "failure")).thenReturn(Optional.of("1.1.1.1"));
        when(lookup.countryCode("8.8.8.8")).thenReturn(Optional.empty());
        when(lookup.countryCode("9.9.9.9")).thenReturn(Optional.of("USA"));
        when(lookup.countryCode("1.1.1.1")).thenThrow(new IllegalStateException("reader failed"));
        TransientCountryResolver resolver = new TransientCountryResolver(true, clientIps, lookup);

        assertThat(resolver.resolve("peer", "miss")).isEqualTo("ZZ");
        assertThat(resolver.resolve("peer", "invalid")).isEqualTo("ZZ");
        assertThat(resolver.resolve("peer", "failure")).isEqualTo("ZZ");
    }

    @Test
    void closesOwnedLookup() throws Exception {
        CountryLookup lookup = mock(CountryLookup.class);
        TransientCountryResolver resolver = new TransientCountryResolver(
                true, mock(TrustedCaddyClientIpResolver.class), lookup);

        resolver.close();

        verify(lookup).close();
    }
}
