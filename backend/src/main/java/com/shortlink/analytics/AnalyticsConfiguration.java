package com.shortlink.analytics;

import java.util.Arrays;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class AnalyticsConfiguration {
    @Bean
    TransientCountryResolver transientCountryResolver(
            @Value("${analytics.country.enabled:false}") boolean enabled,
            @Value("${analytics.country.trusted-caddy-peers:}") String peers) {
        Set<String> trusted = Arrays.stream(peers.split(","))
                .map(String::trim).filter(value -> !value.isBlank()).collect(java.util.stream.Collectors.toSet());
        return new TransientCountryResolver(enabled, trusted);
    }
}
