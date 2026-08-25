package com.shortlink.gateway;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Set;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

class TrustedCaddyClientIpResolverTest {
    @Test
    void rejectsClientIpWhenNoPeersAreTrusted() {
        TrustedCaddyClientIpResolver resolver = new TrustedCaddyClientIpResolver(Set.of());

        assertThat(resolver.resolve("10.0.0.5", "203.0.113.10")).isEmpty();
    }

    @Test
    void acceptsAndNormalizesIpv4FromTrustedPeer() {
        TrustedCaddyClientIpResolver resolver = new TrustedCaddyClientIpResolver(Set.of("10.0.0.5"));

        assertThat(resolver.resolve("10.0.0.5", "203.000.113.010")).contains("203.0.113.10");
    }

    @Test
    void acceptsAndNormalizesIpv6FromTrustedPeer() {
        TrustedCaddyClientIpResolver resolver = new TrustedCaddyClientIpResolver(Set.of("2001:db8::5"));

        assertThat(resolver.resolve("2001:db8::5", "2001:db8::10"))
                .contains("2001:db8:0:0:0:0:0:10");
    }

    @Test
    void matchesEquivalentNormalizedTrustedPeerForms() {
        TrustedCaddyClientIpResolver resolver = new TrustedCaddyClientIpResolver(
                Set.of("2001:0db8:0000:0000:0000:0000:0000:0005"));

        assertThat(resolver.resolve("2001:db8::5", "203.0.113.10")).contains("203.0.113.10");
    }

    @Test
    void rejectsSpoofedClientIpFromUntrustedPeer() {
        TrustedCaddyClientIpResolver resolver = new TrustedCaddyClientIpResolver(Set.of("10.0.0.5"));

        assertThat(resolver.resolve("192.0.2.1", "203.0.113.10")).isEmpty();
    }

    @Test
    void fallsBackToNormalizedRemoteAddressWhenPeerIsUntrusted() {
        TrustedCaddyClientIpResolver resolver = new TrustedCaddyClientIpResolver(Set.of("10.0.0.5"));

        assertThat(resolver.resolveOrRemote("192.0.2.001", "203.0.113.10"))
                .contains("192.0.2.1");
    }

    @Test
    void usesHeaderOnlyForConfiguredPeer() {
        TrustedCaddyClientIpResolver resolver = new TrustedCaddyClientIpResolver(Set.of("10.0.0.5"));

        assertThat(resolver.resolveOrRemote("10.0.0.5", "203.0.113.010"))
                .contains("203.0.113.10");
    }

    @Test
    void ignoresInvalidConfiguredPeersAndFailsClosed() {
        TrustedCaddyClientIpResolver resolver = new TrustedCaddyClientIpResolver(
                List.of("caddy.internal", "10.0.0.999", "2001:db8::5%eth0", "203.0.113.1,203.0.113.2"));

        assertThat(resolver.resolve("10.0.0.999", "203.0.113.10")).isEmpty();
        assertThat(resolver.resolve("2001:db8::5", "203.0.113.10")).isEmpty();
    }

    @ParameterizedTest
    @MethodSource("rejectedClientIps")
    void rejectsValuesThatAreNotSingleIpLiterals(String clientIp) {
        TrustedCaddyClientIpResolver resolver = new TrustedCaddyClientIpResolver(Set.of("10.0.0.5"));

        assertThat(resolver.resolve("10.0.0.5", clientIp)).isEmpty();
    }

    private static Stream<Arguments> rejectedClientIps() {
        return Stream.of(
                Arguments.of((String) null),
                Arguments.of(""),
                Arguments.of("   "),
                Arguments.of("localhost"),
                Arguments.of("caddy.internal"),
                Arguments.of("203.0.113.999"),
                Arguments.of("2001:db8:::10"),
                Arguments.of("203.0.113.10, 198.51.100.20"),
                Arguments.of("203.0.113.10,203.0.113.10"),
                Arguments.of("fe80::1%eth0"));
    }
}
