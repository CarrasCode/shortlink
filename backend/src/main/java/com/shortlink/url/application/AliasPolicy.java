package com.shortlink.url.application;

import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

public final class AliasPolicy {
    private static final Pattern FORMAT = Pattern.compile(
            "^[A-Za-z0-9](?:[A-Za-z0-9-]{1,30}[A-Za-z0-9])?$");
    private static final Pattern ENCODED_STRUCTURE = Pattern.compile(
            "(?i)%2f|%5c|%2e|%(?:0[0-9a-f]|1[0-9a-f]|7f)");
    private static final Set<String> RESERVED = Set.of();

    private AliasPolicy() { }

    public static Alias validateForCreation(String display) {
        if (structurallyForbidden(display)) throw new AliasStructurallyForbiddenException();
        if (display == null || !FORMAT.matcher(display).matches()) throw new AliasInvalidFormatException();
        String canonical = display.toLowerCase(Locale.ROOT);
        if (RESERVED.contains(canonical)) throw new AliasReservedException();
        return new Alias(display, canonical);
    }

    public static Optional<String> canonicalForResolution(String value) {
        if (value == null || structurallyForbidden(value) || !FORMAT.matcher(value).matches()) {
            return Optional.empty();
        }
        String canonical = value.toLowerCase(Locale.ROOT);
        return RESERVED.contains(canonical) ? Optional.empty() : Optional.of(canonical);
    }

    private static boolean structurallyForbidden(String value) {
        if (value == null) return false;
        if (value.equals(".") || value.equals("..") || value.indexOf('/') >= 0 || value.indexOf('\\') >= 0) {
            return true;
        }
        if (ENCODED_STRUCTURE.matcher(value).find()) return true;
        return value.chars().anyMatch(character -> character < 0x20 || character == 0x7f);
    }

    public record Alias(String display, String canonical) { }
}
