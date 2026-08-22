package com.shortlink.identity;

import java.util.Locale;
import java.util.regex.Pattern;

public final class IdentityRules {
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private IdentityRules() { }
    public static String email(String value) {
        if (value == null) throw new IllegalArgumentException("Invalid email");
        String canonical = value.trim().toLowerCase(Locale.ROOT);
        if (!EMAIL.matcher(canonical).matches()) throw new IllegalArgumentException("Invalid email");
        return canonical;
    }
    public static boolean passwordIsValid(String value) { return value != null && value.length() >= 12; }
}
