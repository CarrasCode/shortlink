package com.shortlink.analytics;

import com.shortlink.gateway.TrustedCaddyClientIpResolver;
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
            TrustedCaddyClientIpResolver clientIpResolver) {
        return new TransientCountryResolver(enabled, clientIpResolver);
    }
}
