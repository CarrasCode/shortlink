package com.shortlink.url.application;

public class InvalidExpirationPolicyException extends RuntimeException {
    public InvalidExpirationPolicyException() {
        super("Invalid expiration policy");
    }
}
