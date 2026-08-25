package com.shortlink.gateway;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

public final class TrustedCaddyClientIpResolver {
    private final Set<String> trustedPeers;

    public TrustedCaddyClientIpResolver(Collection<String> trustedPeers) {
        Set<String> normalizedPeers = new HashSet<>();
        if (trustedPeers != null) {
            trustedPeers.stream()
                    .filter(peer -> peer != null && !peer.isBlank())
                    .map(String::trim)
                    .map(TrustedCaddyClientIpResolver::normalizeIp)
                    .flatMap(Optional::stream)
                    .forEach(normalizedPeers::add);
        }
        this.trustedPeers = Set.copyOf(normalizedPeers);
    }

    public Optional<String> resolve(String peerAddress, String clientIp) {
        Optional<String> normalizedPeer = normalizeIp(peerAddress);
        if (normalizedPeer.isEmpty() || !trustedPeers.contains(normalizedPeer.get())) {
            return Optional.empty();
        }
        return normalizeIp(clientIp);
    }

    public Optional<String> resolveOrRemote(String peerAddress, String clientIp) {
        return resolve(peerAddress, clientIp).or(() -> normalizeIp(peerAddress));
    }

    private static Optional<String> normalizeIp(String value) {
        if (value == null || value.isBlank() || !value.equals(value.trim())
                || value.indexOf(',') >= 0 || value.indexOf('%') >= 0) {
            return Optional.empty();
        }
        if (value.indexOf(':') >= 0) {
            return normalizeIpv6(value);
        }
        return normalizeIpv4(value);
    }

    private static Optional<String> normalizeIpv4(String value) {
        String[] octets = value.split("\\.", -1);
        if (octets.length != 4) {
            return Optional.empty();
        }

        StringBuilder normalized = new StringBuilder();
        for (String octet : octets) {
            if (octet.isEmpty() || octet.length() > 3) {
                return Optional.empty();
            }
            int number = 0;
            for (int index = 0; index < octet.length(); index++) {
                char character = octet.charAt(index);
                if (character < '0' || character > '9') {
                    return Optional.empty();
                }
                number = number * 10 + character - '0';
            }
            if (number > 255) {
                return Optional.empty();
            }
            if (!normalized.isEmpty()) {
                normalized.append('.');
            }
            normalized.append(number);
        }
        return Optional.of(normalized.toString());
    }

    private static Optional<String> normalizeIpv6(String value) {
        String candidate = value;
        if (candidate.indexOf('.') >= 0) {
            int finalColon = candidate.lastIndexOf(':');
            if (finalColon < 0) {
                return Optional.empty();
            }
            Optional<String> ipv4 = normalizeIpv4(candidate.substring(finalColon + 1));
            if (ipv4.isEmpty()) {
                return Optional.empty();
            }
            String[] octets = ipv4.get().split("\\.");
            int high = Integer.parseInt(octets[0]) * 256 + Integer.parseInt(octets[1]);
            int low = Integer.parseInt(octets[2]) * 256 + Integer.parseInt(octets[3]);
            candidate = candidate.substring(0, finalColon + 1)
                    + Integer.toHexString(high) + ":" + Integer.toHexString(low);
        }

        int compression = candidate.indexOf("::");
        if (compression >= 0 && candidate.indexOf("::", compression + 2) >= 0) {
            return Optional.empty();
        }
        List<Integer> left = parseIpv6Section(compression < 0 ? candidate : candidate.substring(0, compression));
        List<Integer> right = compression < 0
                ? List.of()
                : parseIpv6Section(candidate.substring(compression + 2));
        if (left == null || right == null) {
            return Optional.empty();
        }

        int omittedGroups = 8 - left.size() - right.size();
        if ((compression < 0 && omittedGroups != 0) || (compression >= 0 && omittedGroups < 1)) {
            return Optional.empty();
        }
        List<Integer> groups = new ArrayList<>(8);
        groups.addAll(left);
        for (int index = 0; index < omittedGroups; index++) {
            groups.add(0);
        }
        groups.addAll(right);
        return Optional.of(groups.stream()
                .map(Integer::toHexString)
                .collect(java.util.stream.Collectors.joining(":")));
    }

    private static List<Integer> parseIpv6Section(String section) {
        if (section.isEmpty()) {
            return List.of();
        }
        List<Integer> groups = new ArrayList<>();
        for (String group : section.split(":", -1)) {
            if (group.isEmpty() || group.length() > 4) {
                return null;
            }
            int number = 0;
            for (int index = 0; index < group.length(); index++) {
                int digit = Character.digit(group.charAt(index), 16);
                if (digit < 0) {
                    return null;
                }
                number = number * 16 + digit;
            }
            groups.add(number);
        }
        return groups;
    }
}
