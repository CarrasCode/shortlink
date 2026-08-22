package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shortlink.url.application.AliasInvalidFormatException;
import com.shortlink.url.application.AliasPolicy;
import com.shortlink.url.application.AliasStructurallyForbiddenException;
import org.junit.jupiter.api.Test;

class AliasPolicyTest {
    @Test
    void acceptsOnlyTheExactAsciiGrammarAndPreservesDisplayCase() {
        assertThat(AliasPolicy.validateForCreation("Ab-3").display()).isEqualTo("Ab-3");
        assertThat(AliasPolicy.validateForCreation("Ab-3").canonical()).isEqualTo("ab-3");
        assertThat(AliasPolicy.validateForCreation("a".repeat(32)).canonical()).hasSize(32);
        for (String invalid : new String[]{"ab", "a".repeat(33), "-abc", "abc-", "a_b", "Ábc", " abc"}) {
            assertThatThrownBy(() -> AliasPolicy.validateForCreation(invalid))
                    .as(invalid).isInstanceOf(AliasInvalidFormatException.class);
        }
    }

    @Test
    void separatesStructuralRejectionAndHidesMalformedResolutionAsMissing() {
        for (String forbidden : new String[]{"a/b", "a\\b", ".", "..", "a%2Fb", "a\u0000b"}) {
            assertThatThrownBy(() -> AliasPolicy.validateForCreation(forbidden))
                    .as(forbidden).isInstanceOf(AliasStructurallyForbiddenException.class);
            assertThat(AliasPolicy.canonicalForResolution(forbidden)).isEmpty();
        }
        assertThat(AliasPolicy.canonicalForResolution("MY-Story")).contains("my-story");
    }
}
