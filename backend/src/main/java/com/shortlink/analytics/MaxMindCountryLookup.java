package com.shortlink.analytics;

import com.maxmind.db.MaxMindDbConstructor;
import com.maxmind.db.MaxMindDbParameter;
import com.maxmind.db.Reader;
import java.io.IOException;
import java.net.InetAddress;
import java.nio.file.Path;
import java.util.Optional;
import java.util.Set;

interface CountryLookup extends AutoCloseable {
    Optional<String> countryCode(String normalizedIp) throws IOException;

    @Override
    default void close() throws IOException { }
}

final class MaxMindCountryLookup implements CountryLookup {
    private static final Set<String> COUNTRY_EDITIONS = Set.of("GeoLite2-Country", "GeoIP2-Country");
    private final Reader reader;

    MaxMindCountryLookup(Path databasePath) throws IOException {
        Reader opened = new Reader(databasePath.toFile(), Reader.FileMode.MEMORY);
        String edition = opened.getMetadata().databaseType();
        if (!COUNTRY_EDITIONS.contains(edition)) {
            opened.close();
            throw new IllegalArgumentException("MMDB edition must be GeoLite2-Country or GeoIP2-Country");
        }
        this.reader = opened;
    }

    @Override
    public Optional<String> countryCode(String normalizedIp) throws IOException {
        InetAddress address = literalAddress(normalizedIp);
        if (!isPublic(address)) return Optional.empty();
        DatabaseResponse response = reader.get(address, DatabaseResponse.class);
        return response == null || response.country() == null
                ? Optional.empty()
                : Optional.ofNullable(response.country().isoCode());
    }

    private static InetAddress literalAddress(String value) throws IOException {
        String[] parts = value.split(":", -1);
        byte[] bytes;
        if (parts.length == 1) {
            String[] octets = value.split("\\.");
            if (octets.length != 4) throw new IOException("Invalid normalized IPv4 address");
            bytes = new byte[4];
            for (int i = 0; i < 4; i++) bytes[i] = (byte) Integer.parseInt(octets[i]);
        } else {
            if (parts.length != 8) throw new IOException("Invalid normalized IPv6 address");
            bytes = new byte[16];
            for (int i = 0; i < 8; i++) {
                int group = Integer.parseInt(parts[i], 16);
                bytes[i * 2] = (byte) (group >>> 8);
                bytes[i * 2 + 1] = (byte) group;
            }
        }
        return InetAddress.getByAddress(bytes);
    }

    private static boolean isPublic(InetAddress address) {
        if (address.isAnyLocalAddress() || address.isLoopbackAddress() || address.isLinkLocalAddress()
                || address.isSiteLocalAddress() || address.isMulticastAddress()) return false;
        byte[] bytes = address.getAddress();
        if (bytes.length == 4) {
            int first = Byte.toUnsignedInt(bytes[0]);
            int second = Byte.toUnsignedInt(bytes[1]);
            int third = Byte.toUnsignedInt(bytes[2]);
            return first != 0 && first < 224
                    && !(first == 100 && second >= 64 && second <= 127)
                    && !(first == 192 && second == 0 && (third == 0 || third == 2))
                    && !(first == 198 && (second == 18 || second == 19))
                    && !(first == 198 && second == 51 && third == 100)
                    && !(first == 203 && second == 0 && third == 113);
        }
        return !(bytes[0] == 0x20 && bytes[1] == 0x01
                && Byte.toUnsignedInt(bytes[2]) == 0x0d && Byte.toUnsignedInt(bytes[3]) == 0xb8);
    }

    public record DatabaseResponse(Country country) {
        @MaxMindDbConstructor
        public DatabaseResponse(@MaxMindDbParameter(name = "country") Country country) { this.country = country; }
    }

    public record Country(String isoCode) {
        @MaxMindDbConstructor
        public Country(@MaxMindDbParameter(name = "iso_code") String isoCode) { this.isoCode = isoCode; }
    }

    @Override
    public void close() throws IOException {
        reader.close();
    }
}
