package com.shortlink.reputation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shortlink.reputation.infrastructure.configuration.ReputationMode;
import com.shortlink.reputation.infrastructure.configuration.ReputationProperties;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class ReputationPropertiesTest {
    @Test
    void disabledModeKeepsProviderWorkerAndEnforcementDisabled() {
        var properties = ReputationProperties.disabledDefaults();
        assertThat(properties.mode()).isEqualTo(ReputationMode.DISABLED);
        assertThat(properties.providerCallsAllowed()).isFalse();
        assertThat(properties.enforcementAllowed()).isFalse();
    }

    @Test
    void activeModesEnableReviewAndOnlyEnforceBlocksRedirects() {
        var observe = new ReputationProperties(ReputationMode.OBSERVE, "key");
        var enforce = new ReputationProperties(ReputationMode.ENFORCE, "key");

        assertThat(observe.providerCallsAllowed()).isTrue();
        assertThat(observe.enforcementAllowed()).isFalse();
        assertThat(enforce.providerCallsAllowed()).isTrue();
        assertThat(enforce.enforcementAllowed()).isTrue();
    }

    @Test
    void activeModesRequireANonblankBackendKey() {
        assertThatThrownBy(() -> new ReputationProperties(ReputationMode.OBSERVE, " "))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("backend-key is required");
        assertThatThrownBy(() -> new ReputationProperties(ReputationMode.ENFORCE, null))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("backend-key is required");
    }

    @Test
    void bindsLowercaseModesThroughSpring() {
        new ApplicationContextRunner()
                .withUserConfiguration(com.shortlink.reputation.infrastructure.configuration.ReputationConfiguration.class)
                .withPropertyValues("reputation.mode=observe", "reputation.backend-key=test-key")
                .run(context -> {
                    assertThat(context).hasSingleBean(ReputationProperties.class);
                    assertThat(context.getBean(ReputationProperties.class).mode()).isEqualTo(ReputationMode.OBSERVE);
                });
    }

    @Test
    void failsStartupWhenAnActiveModeHasNoBackendKey() {
        new ApplicationContextRunner()
                .withUserConfiguration(com.shortlink.reputation.infrastructure.configuration.ReputationConfiguration.class)
                .withPropertyValues("reputation.mode=enforce", "reputation.backend-key=")
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure()).hasRootCauseMessage(
                            "reputation.backend-key is required when reputation.mode is active");
                });
    }
}
