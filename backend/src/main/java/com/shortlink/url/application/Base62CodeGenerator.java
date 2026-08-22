package com.shortlink.url.application;

import java.security.SecureRandom;
import org.springframework.stereotype.Component;

@Component
public class Base62CodeGenerator implements CodeGenerator {
    private static final String ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    private static final int LENGTH = 8;
    private final SecureRandom random;

    public Base62CodeGenerator(SecureRandom random) {
        this.random = random;
    }

    @Override
    public String nextCode() {
        StringBuilder code = new StringBuilder(LENGTH);
        for (int i = 0; i < LENGTH; i++) {
            code.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        }
        return code.toString();
    }
}
