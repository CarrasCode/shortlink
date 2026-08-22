package com.shortlink.identity;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("identity.abuse")
public record AbuseProperties(int maxAttempts, Duration window) { }
