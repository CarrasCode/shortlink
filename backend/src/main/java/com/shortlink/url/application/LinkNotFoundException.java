package com.shortlink.url.application;

public class LinkNotFoundException extends RuntimeException {
    public LinkNotFoundException() { super("Short link was not found"); }
}
