package com.shortlink.analytics;

import java.net.InetAddress;
import java.util.Set;

public final class TransientCountryResolver {
    public static final String UNKNOWN = "ZZ";
    private final boolean enabled;
    private final Set<String> trustedPeers;

    public TransientCountryResolver(boolean enabled, Set<String> trustedPeers) {
        this.enabled = enabled;
        this.trustedPeers = Set.copyOf(trustedPeers);
    }

    public String resolve(String peerAddress, String clientIp) {
        if (!enabled || peerAddress == null || !trustedPeers.contains(peerAddress) || !validIp(clientIp)) return UNKNOWN;
        return UNKNOWN;
    }

    private boolean validIp(String value) {
        try {
            return value != null && !value.isBlank() && InetAddress.getByName(value).getHostAddress().equals(value);
        } catch (Exception failure) {
            return false;
        }
    }
}
