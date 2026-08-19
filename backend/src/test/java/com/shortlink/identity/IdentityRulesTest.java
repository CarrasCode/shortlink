package com.shortlink.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class IdentityRulesTest {
    @Test
    void canonicalizesEmailAndAcceptsTwelveCharacterPassword() {
        assertThat(IdentityRules.email(" Alice@Example.com ")).isEqualTo("alice@example.com");
        assertThat(IdentityRules.passwordIsValid("123456789012")).isTrue();
    }

    @Test
    void rejectsShortPasswordsAndMalformedEmails() {
        assertThat(IdentityRules.passwordIsValid("12345678901")).isFalse();
        assertThatThrownBy(() -> IdentityRules.email("not-an-email"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
