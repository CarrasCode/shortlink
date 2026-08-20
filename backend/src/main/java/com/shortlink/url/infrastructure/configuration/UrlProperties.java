package com.shortlink.url.infrastructure.configuration;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "url")
public record UrlProperties(Duration lifetime, String publicOrigin) {
    public UrlProperties {
        if (lifetime == null || lifetime.isZero() || lifetime.isNegative()) {
            throw new IllegalArgumentException("url.lifetime must be positive");
        }
        if (publicOrigin == null || publicOrigin.isBlank()) throw new IllegalArgumentException("url.public-origin must be configured");
    }
}
