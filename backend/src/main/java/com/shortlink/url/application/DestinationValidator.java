package com.shortlink.url.application;

import java.net.URI;
import java.net.URISyntaxException;
import java.net.IDN;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

@Component
public class DestinationValidator {
    public static final int MAX_UTF8_BYTES = 2048;
    private static final Pattern IPV4 = Pattern.compile("(?:\\d{1,3}\\.){3}\\d{1,3}");

    public String validate(String destination) {
        if (destination == null || destination.getBytes(StandardCharsets.UTF_8).length > MAX_UTF8_BYTES) {
            throw new InvalidDestinationException();
        }
        try {
            URI uri = new URI(destination);
            String scheme = uri.getScheme();
            String host = rawHost(uri);
            if (scheme == null || (!(scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https")))
                    || !uri.isAbsolute() || host == null || host.isBlank() || uri.getUserInfo() != null
                    || uri.getPort() < -1 || uri.getPort() > 65535) {
                throw new InvalidDestinationException();
            }
            String asciiHost = normalizeHost(host);
            if (unsafeHost(asciiHost)) {
                throw new InvalidDestinationException();
            }
            return destination;
        } catch (URISyntaxException | IllegalArgumentException failure) {
            throw new InvalidDestinationException();
        }
    }

    private String rawHost(URI uri) {
        String authority = uri.getRawAuthority();
        if (authority == null || authority.isBlank() || authority.indexOf('@') >= 0) {
            return null;
        }
        if (authority.startsWith("[")) {
            int end = authority.indexOf(']');
            return end > 1 ? authority.substring(0, end + 1) : null;
        }
        int colon = authority.lastIndexOf(':');
        if (colon > 0 && authority.substring(colon + 1).matches("\\d+")) {
            return authority.substring(0, colon);
        }
        return authority;
    }

    private String normalizeHost(String rawHost) {
        if (rawHost.indexOf(':') >= 0) {
            return rawHost.toLowerCase(Locale.ROOT);
        }
        String ascii = IDN.toASCII(rawHost, IDN.USE_STD3_ASCII_RULES).toLowerCase(Locale.ROOT);
        if (ascii.length() > 253 || ascii.startsWith(".") || ascii.endsWith(".")
                || ascii.contains("..")) {
            throw new InvalidDestinationException();
        }
        for (String label : ascii.split("\\.", -1)) {
            if (label.isEmpty() || label.length() > 63) {
                throw new InvalidDestinationException();
            }
        }
        return ascii;
    }

    private boolean unsafeHost(String host) {
        if (host.equals("localhost") || host.equals("localhost.")) {
            return true;
        }
        if (IPV4.matcher(host).matches()) {
            return unsafeIpv4(host);
        }
        if (host.indexOf(':') >= 0) {
            String compact = host.replace("[", "").replace("]", "").toLowerCase(Locale.ROOT);
            return compact.equals("::1") || compact.equals("::") || compact.startsWith("fe80:")
                    || compact.startsWith("fc") || compact.startsWith("fd") || compact.startsWith("ff")
                    || compact.startsWith("2001:db8:") || compact.startsWith("::ffff:127.")
                    || compact.startsWith("::ffff:10.") || compact.startsWith("::ffff:192.168.");
        }
        return false;
    }

    private boolean unsafeIpv4(String value) {
        String[] parts = value.split("\\.");
        int a = Integer.parseInt(parts[0]);
        int b = Integer.parseInt(parts[1]);
        int c = Integer.parseInt(parts[2]);
        int d = Integer.parseInt(parts[3]);
        if (a > 255 || b > 255 || c > 255 || d > 255) return true;
        return a == 0 || a == 10 || a == 127 || a >= 224
                || (a == 100 && b >= 64 && b <= 127)
                || (a == 169 && b == 254) || (a == 172 && b >= 16 && b <= 31)
                || (a == 192 && (b == 0 || b == 168))
                || (a == 198 && (b == 18 || b == 19)) || (a == 203 && b == 0);
    }
}
