package com.shortlink.analytics;

import com.shortlink.gateway.TrustedCaddyClientIpResolver;
import java.util.Set;

public final class TransientCountryResolver {
    public static final String UNKNOWN = "ZZ";
    private final boolean enabled;
    private final TrustedCaddyClientIpResolver clientIpResolver;

    public TransientCountryResolver(boolean enabled, Set<String> trustedPeers) {
        this(enabled, new TrustedCaddyClientIpResolver(trustedPeers));
    }

    public TransientCountryResolver(boolean enabled, TrustedCaddyClientIpResolver clientIpResolver) {
        this.enabled = enabled;
        this.clientIpResolver = clientIpResolver;
    }

    public String resolve(String peerAddress, String clientIp) {
        if (!enabled) return UNKNOWN;
        if (clientIpResolver.resolve(peerAddress, clientIp).isEmpty()) return UNKNOWN;
        return UNKNOWN;
    }
}
