package com.shortlink.reputation.infrastructure.configuration;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "reputation.maintenance")
public record ReputationMaintenanceProperties(boolean enabled, String actor) {
    public boolean authorizes(String suppliedActor) {
        return enabled && actor != null && actor.equals(suppliedActor);
    }
}
