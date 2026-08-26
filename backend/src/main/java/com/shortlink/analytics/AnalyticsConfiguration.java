package com.shortlink.analytics;

import com.shortlink.gateway.TrustedCaddyClientIpResolver;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class AnalyticsConfiguration {
    @Bean
    TrustedCaddyClientIpResolver trustedCaddyClientIpResolver(
            @Value("${analytics.country.trusted-caddy-peers:}") String peers) {
        Set<String> trusted = Arrays.stream(peers.split(","))
                .map(String::trim).filter(value -> !value.isBlank()).collect(java.util.stream.Collectors.toSet());
        return new TrustedCaddyClientIpResolver(trusted);
    }

    @Bean
    TransientCountryResolver transientCountryResolver(
            @Value("${analytics.country.enabled:false}") boolean enabled,
            @Value("${analytics.country.database-path:}") String databasePath,
            TrustedCaddyClientIpResolver clientIpResolver) {
        if (!enabled) return new TransientCountryResolver(false, clientIpResolver, null);
        if (databasePath == null || databasePath.isBlank()) {
            throw new IllegalStateException("ANALYTICS_COUNTRY_DATABASE_PATH must be configured when country analytics is enabled");
        }
        Path path = Path.of(databasePath);
        if (!Files.isRegularFile(path) || !Files.isReadable(path)) {
            throw new IllegalStateException("Country MMDB must be a readable regular file: " + path);
        }
        try {
            return new TransientCountryResolver(true, clientIpResolver, new MaxMindCountryLookup(path));
        } catch (IOException | RuntimeException failure) {
            throw new IllegalStateException("Unable to open a valid country MMDB: " + path, failure);
        }
    }
}
