package com.shortlink.reputation.infrastructure.configuration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;

@ConfigurationProperties(prefix = "reputation")
public record ReputationProperties(ReputationMode mode, String backendKey) {
    @ConstructorBinding
    public ReputationProperties {
        if (mode == null) {
            throw new IllegalArgumentException("reputation.mode is required");
        }
        if (mode != ReputationMode.DISABLED && (backendKey == null || backendKey.isBlank())) {
            throw new IllegalArgumentException("reputation.backend-key is required when reputation.mode is active");
        }
    }

    public boolean providerCallsAllowed() {
        return mode != ReputationMode.DISABLED;
    }

    public boolean enforcementAllowed() {
        return mode == ReputationMode.ENFORCE;
    }

    public static ReputationProperties disabledDefaults() {
        return new ReputationProperties(ReputationMode.DISABLED, "");
    }
}
