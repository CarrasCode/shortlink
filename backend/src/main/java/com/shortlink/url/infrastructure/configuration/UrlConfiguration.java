package com.shortlink.url.infrastructure.configuration;

import java.security.SecureRandom;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(UrlProperties.class)
public class UrlConfiguration {
    @Bean
    SecureRandom urlSecureRandom() {
        return new SecureRandom();
    }
}
