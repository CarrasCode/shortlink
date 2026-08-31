package com.shortlink.url.application;

public class ExpirationAuthenticationRequiredException extends RuntimeException {
    public ExpirationAuthenticationRequiredException() {
        super("Expiration selection requires authentication");
    }
}
