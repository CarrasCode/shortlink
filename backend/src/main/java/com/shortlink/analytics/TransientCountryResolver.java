package com.shortlink.analytics;

import com.shortlink.gateway.TrustedCaddyClientIpResolver;
import java.io.IOException;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

public final class TransientCountryResolver implements AutoCloseable {
    public static final String UNKNOWN = "ZZ";
    private final boolean enabled;
    private final TrustedCaddyClientIpResolver clientIpResolver;
    private final CountryLookup lookup;

    TransientCountryResolver(boolean enabled, Set<String> trustedPeers) {
        this(enabled, new TrustedCaddyClientIpResolver(trustedPeers), null);
    }

    TransientCountryResolver(boolean enabled, TrustedCaddyClientIpResolver clientIpResolver, CountryLookup lookup) {
        this.enabled = enabled;
        this.clientIpResolver = clientIpResolver;
        this.lookup = lookup;
    }

    public String resolve(String peerAddress, String clientIp) {
        if (!enabled) return UNKNOWN;
        Optional<String> trustedIp = clientIpResolver.resolve(peerAddress, clientIp);
        if (trustedIp.isEmpty()) return UNKNOWN;
        try {
            Optional<String> result = lookup.countryCode(trustedIp.get());
            if (result == null) return UNKNOWN;
            String country = result.orElse(UNKNOWN).toUpperCase(Locale.ROOT);
            return isAlpha2(country) ? country : UNKNOWN;
        } catch (IOException | RuntimeException failure) {
            return UNKNOWN;
        }
    }

    private static boolean isAlpha2(String value) {
        return value.length() == 2
                && value.charAt(0) >= 'A' && value.charAt(0) <= 'Z'
                && value.charAt(1) >= 'A' && value.charAt(1) <= 'Z';
    }

    @Override
    public void close() throws IOException {
        if (lookup != null) lookup.close();
    }
}
