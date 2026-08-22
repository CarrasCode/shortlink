package com.shortlink.url.application;

public class InvalidDestinationException extends RuntimeException {
    public InvalidDestinationException() {
        super("Destination must be a safe absolute HTTP or HTTPS URL");
    }
}
