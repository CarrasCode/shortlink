package com.shortlink.url.application;

public class ExpirationVerifiedOwnerRequiredException extends RuntimeException {
    public ExpirationVerifiedOwnerRequiredException() {
        super("Expiration selection requires a verified owner");
    }
}
