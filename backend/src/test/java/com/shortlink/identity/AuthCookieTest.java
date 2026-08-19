package com.shortlink.identity;

import static org.assertj.core.api.Assertions.assertThat;

import com.shortlink.identity.infrastructure.AuthCookie;
import java.time.Duration;
import org.junit.jupiter.api.Test;

class AuthCookieTest {
    @Test
    void authCookiesAreHostOnlyHttpOnlySecureLaxAndRootScoped() {
        String header = AuthCookie.token("SL_ACCESS", "value", Duration.ofMinutes(15), true).toString();
        assertThat(header).contains("HttpOnly", "Secure", "SameSite=Lax", "Path=/", "Max-Age=900")
                .doesNotContain("Domain=");
        assertThat(AuthCookie.csrf("token", true).toString()).doesNotContain("HttpOnly");
    }
}
