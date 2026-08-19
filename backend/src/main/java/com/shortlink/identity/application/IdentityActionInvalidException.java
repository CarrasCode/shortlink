package com.shortlink.identity.application;

public class IdentityActionInvalidException extends RuntimeException {
    public IdentityActionInvalidException() { super("The authentication action is invalid"); }
}
