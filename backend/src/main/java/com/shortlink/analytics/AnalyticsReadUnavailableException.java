package com.shortlink.analytics;

public class AnalyticsReadUnavailableException extends RuntimeException {
    public AnalyticsReadUnavailableException() { super("Analytics are temporarily unavailable"); }
    public AnalyticsReadUnavailableException(Throwable cause) { super("Analytics are temporarily unavailable", cause); }
}
