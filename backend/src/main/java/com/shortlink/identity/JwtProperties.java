package com.shortlink.identity;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("identity.jwt")
public record JwtProperties(String issuer, String audience, Duration accessTtl, Duration refreshTtl,
                             boolean secureCookies, String keyId, String privateKey, String publicKey) { }
