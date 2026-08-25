package com.shortlink.reputation.infrastructure.configuration;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;

@ConfigurationProperties(prefix = "reputation")
public record ReputationProperties(boolean providerCallsEnabled, boolean workerEnabled,
                                   boolean enforcementEnabled, boolean accountApproved,
                                   boolean termsApproved, boolean urlProcessingApproved,
                                   boolean warningApproved, boolean freshnessApproved,
                                   Duration reviewDeadline, boolean backendKeyRestricted,
                                   boolean dedicatedCloudProject, boolean tlsEndpoint,
                                   String endpoint, String backendKey, boolean observeOnlyEnabled,
                                   boolean evidenceReady) {
    public ReputationProperties(boolean providerCallsEnabled, boolean workerEnabled,
                                boolean enforcementEnabled, boolean accountApproved,
                                boolean termsApproved, boolean urlProcessingApproved,
                                boolean warningApproved, boolean freshnessApproved,
                                Duration reviewDeadline) {
        this(providerCallsEnabled, workerEnabled, enforcementEnabled, accountApproved, termsApproved,
                urlProcessingApproved, warningApproved, freshnessApproved, reviewDeadline,
                false, false, false, "https://webrisk.googleapis.com", "", false, false);
    }
    public ReputationProperties(boolean providerCallsEnabled, boolean workerEnabled,
                                boolean enforcementEnabled, boolean accountApproved,
                                boolean termsApproved, boolean urlProcessingApproved,
                                boolean warningApproved, boolean freshnessApproved,
                                Duration reviewDeadline, boolean backendKeyRestricted,
                                boolean dedicatedCloudProject, boolean tlsEndpoint,
                                String endpoint, String backendKey) {
        this(providerCallsEnabled, workerEnabled, enforcementEnabled, accountApproved, termsApproved,
                urlProcessingApproved, warningApproved, freshnessApproved, reviewDeadline,
                backendKeyRestricted, dedicatedCloudProject, tlsEndpoint, endpoint, backendKey, false, false);
    }
    @ConstructorBinding
    public ReputationProperties {
        if (reviewDeadline == null || reviewDeadline.isNegative() || reviewDeadline.isZero()) {
            throw new IllegalArgumentException("reputation.review-deadline must be positive");
        }
        if (reviewDeadline.compareTo(Duration.ofHours(24)) > 0) {
            throw new IllegalArgumentException("reputation.review-deadline must not exceed 24h");
        }
    }

    public boolean providerCallsAllowed() {
        return providerCallsEnabled && accountApproved && termsApproved && urlProcessingApproved
                && warningApproved && freshnessApproved && backendKeyRestricted && dedicatedCloudProject
                && tlsEndpoint && endpoint != null && endpoint.startsWith("https://")
                && backendKey != null && !backendKey.isBlank();
    }

    public boolean observeOnlyRecordingAllowed() {
        return observeOnlyEnabled && providerCallsAllowed();
    }

    public boolean enforcementAllowed() {
        return enforcementEnabled && evidenceReady && providerCallsAllowed();
    }

    public static ReputationProperties disabledDefaults() {
        return new ReputationProperties(false, false, false, false, false, false, false, false,
                Duration.ofHours(24));
    }
}
