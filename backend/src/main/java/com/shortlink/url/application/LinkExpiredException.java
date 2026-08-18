package com.shortlink.url.application;

public class LinkExpiredException extends RuntimeException {
    public LinkExpiredException() { super("Short link has expired"); }
}
