package com.shortlink.url.infrastructure.configuration;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "link-creation.rate-limit")
public record LinkCreationRateLimitProperties(
        String ipHmacSecret,
        Limits anonymous,
        Limits owner,
        Limits ownerIp,
        Duration minuteWindow,
        Duration dayWindow,
        Duration cleanupAge,
        Duration cleanupInterval,
        int cleanupBatchSize) {

    public LinkCreationRateLimitProperties {
        if (ipHmacSecret == null || ipHmacSecret.isBlank()
                || ipHmacSecret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalArgumentException(
                    "link-creation.rate-limit.ip-hmac-secret must be configured with at least 32 UTF-8 bytes");
        }
        requireLimits("anonymous", anonymous);
        requireLimits("owner", owner);
        requireLimits("owner-ip", ownerIp);
        requireDuration("minute-window", minuteWindow);
        requireDuration("day-window", dayWindow);
        if (!Duration.ofMinutes(1).equals(minuteWindow)) {
            throw new IllegalArgumentException("link-creation.rate-limit.minute-window must be exactly 1m");
        }
        if (!Duration.ofDays(1).equals(dayWindow)) {
            throw new IllegalArgumentException("link-creation.rate-limit.day-window must be exactly 1d");
        }
        requireDuration("cleanup-age", cleanupAge);
        if (!Duration.ofHours(48).equals(cleanupAge)) {
            throw new IllegalArgumentException("link-creation.rate-limit.cleanup-age must be exactly 48h");
        }
        requireDuration("cleanup-interval", cleanupInterval);
        if (!Duration.ofHours(1).equals(cleanupInterval)) {
            throw new IllegalArgumentException("link-creation.rate-limit.cleanup-interval must be exactly 1h");
        }
        if (cleanupBatchSize <= 0) {
            throw new IllegalArgumentException("link-creation.rate-limit.cleanup-batch-size must be positive");
        }
    }

    private static void requireLimits(String name, Limits limits) {
        if (limits == null || limits.perMinute() <= 0 || limits.perDay() <= 0) {
            throw new IllegalArgumentException(
                    "link-creation.rate-limit." + name + " rates must be positive");
        }
        if (limits.perMinute() > limits.perDay()) {
            throw new IllegalArgumentException(
                    "link-creation.rate-limit." + name + ".per-minute must not exceed per-day");
        }
    }

    private static void requireDuration(String name, Duration value) {
        if (value == null || value.isZero() || value.isNegative()) {
            throw new IllegalArgumentException("link-creation.rate-limit." + name + " must be positive");
        }
    }

    public record Limits(int perMinute, int perDay) { }
}
