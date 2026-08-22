package com.shortlink.url.application;

public class CodeCollision extends RuntimeException {
    public CodeCollision() {
        super("The generated short-link code already exists");
    }
}
