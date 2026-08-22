package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shortlink.url.application.DestinationValidator;
import com.shortlink.url.application.InvalidDestinationException;
import org.junit.jupiter.api.Test;

class DestinationValidatorTest {
    private final DestinationValidator validator = new DestinationValidator();

    @Test
    void acceptsHttpHttpsAndIdnWithoutNetworkAccess() {
        assertThatCode(() -> validator.validate("https://例え.テスト/path?q=1")).doesNotThrowAnyException();
        assertThatCode(() -> validator.validate("http://example.com")).doesNotThrowAnyException();
    }

    @Test
    void rejectsCredentialsUnsafeLiteralsAndInvalidSyntax() {
        for (String value : new String[]{"//example.com", "ftp://example.com", "https://u:p@example.com",
                "http://localhost", "http://127.0.0.1", "http://10.0.0.1", "http://[::1]",
                "https://example.com:abc/path", "https://example.com:",
                "http://[::ffff:172.16.0.1]/", "http://[::ffff:169.254.1.1]/",
                "http://[::ffff:100.64.0.1]/", "http://[0:0:0:0:0:ffff:ac10:1]/"}) {
            assertThatThrownBy(() -> validator.validate(value)).isInstanceOf(InvalidDestinationException.class);
        }
    }

    @Test
    void enforcesUtf8ByteLimit() {
        String prefix = "https://example.com/";
        String valid = prefix + "é".repeat((DestinationValidator.MAX_UTF8_BYTES -
                prefix.getBytes(java.nio.charset.StandardCharsets.UTF_8).length) / 2);
        assertThatCode(() -> validator.validate(valid)).doesNotThrowAnyException();
        assertThatThrownBy(() -> validator.validate(valid + "é"))
                .isInstanceOf(InvalidDestinationException.class);
    }
}
