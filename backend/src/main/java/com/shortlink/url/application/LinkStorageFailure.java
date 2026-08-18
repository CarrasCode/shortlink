package com.shortlink.url.application;

public class LinkStorageFailure extends RuntimeException {
    public LinkStorageFailure(Throwable cause) {
        super("Short-link storage is unavailable", cause);
    }
}
