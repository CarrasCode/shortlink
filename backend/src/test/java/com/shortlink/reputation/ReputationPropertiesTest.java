package com.shortlink.reputation;

import static org.assertj.core.api.Assertions.assertThat;

import com.shortlink.reputation.infrastructure.configuration.ReputationProperties;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class ReputationPropertiesTest {
    @Test
    void defaultsKeepProviderWorkerAndEnforcementDisabled() {
        var properties = ReputationProperties.disabledDefaults();
        assertThat(properties.providerCallsEnabled()).isFalse();
        assertThat(properties.workerEnabled()).isFalse();
        assertThat(properties.enforcementEnabled()).isFalse();
        assertThat(properties.providerCallsAllowed()).isFalse();
        assertThat(properties.reviewDeadline()).isEqualTo(Duration.ofHours(24));
        assertThat(properties.observeOnlyEnabled()).isFalse();
        assertThat(properties.evidenceReady()).isFalse();
    }

    @Test
    void enforcementRequiresEvidenceAndEveryExternalGate() {
        var gated = new ReputationProperties(true, false, true, true, true, true, true, true,
                Duration.ofHours(24), true, true, true, "https://webrisk.googleapis.com", "key", false, false);
        assertThat(gated.enforcementAllowed()).isFalse();
        var ready = new ReputationProperties(true, false, true, true, true, true, true, true,
                Duration.ofHours(24), true, true, true, "https://webrisk.googleapis.com", "key", false, true);
        assertThat(ready.enforcementAllowed()).isTrue();
        boolean[][] gates = {
                {false, true, true, true, true, true, true, true},
                {true, false, true, true, true, true, true, true},
                {true, true, false, true, true, true, true, true},
                {true, true, true, false, true, true, true, true},
                {true, true, true, true, false, true, true, true},
                {true, true, true, true, true, false, true, true},
                {true, true, true, true, true, true, false, true},
                {true, true, true, true, true, true, true, false}
        };
        for (boolean[] gate : gates) {
            var closed = new ReputationProperties(true, false, true, gate[0], gate[1], gate[2], gate[3], gate[4],
                    Duration.ofHours(24), gate[5], gate[6], gate[7], "https://webrisk.googleapis.com", "key", false, true);
            assertThat(closed.providerCallsAllowed()).isFalse();
            assertThat(closed.enforcementAllowed()).isFalse();
        }
    }

    @Test
    void observeOnlyIsIndependentFromEnforcement() {
        var observe = new ReputationProperties(true, true, false, true, true, true, true, true,
                Duration.ofHours(24), true, true, true, "https://webrisk.googleapis.com", "key", true, false);
        assertThat(observe.providerCallsAllowed()).isTrue();
        assertThat(observe.observeOnlyRecordingAllowed()).isTrue();
        assertThat(observe.enforcementAllowed()).isFalse();
    }

    @Test
    void bindsTheConfigurationPropertiesRecordThroughSpring() {
        new ApplicationContextRunner()
                .withUserConfiguration(com.shortlink.reputation.infrastructure.configuration.ReputationConfiguration.class)
                .withPropertyValues("reputation.review-deadline=24h")
                .run(context -> assertThat(context).hasSingleBean(ReputationProperties.class));
    }
}
