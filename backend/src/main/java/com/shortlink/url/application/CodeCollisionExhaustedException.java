package com.shortlink.url.application;

public class CodeCollisionExhaustedException extends RuntimeException {
    public CodeCollisionExhaustedException() {
        super("Short-link code generation is temporarily exhausted");
    }
}
