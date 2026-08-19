package com.shortlink.identity;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class JwtSecurityTest {
    private final Clock clock = Clock.fixed(Instant.parse("2026-01-01T00:00:00Z"), ZoneOffset.UTC);

    @Test
    void accessAndRefreshClaimsUseTheContractualTtls() throws Exception {
        JwtTokenService tokens = JwtTokenService.testInstance(clock);
        var issued = tokens.issue("user-1", "session-1", 3L);

        assertThat(issued.access().getJWTClaimsSet().getStringClaim("typ")).isEqualTo("access");
        assertThat(issued.refresh().getJWTClaimsSet().getStringClaim("typ")).isEqualTo("refresh");
        assertThat(issued.access().getJWTClaimsSet().getExpirationTime().toInstant()).isEqualTo(Instant.parse("2026-01-01T00:15:00Z"));
        assertThat(issued.refresh().getJWTClaimsSet().getExpirationTime().toInstant()).isEqualTo(Instant.parse("2026-01-08T00:00:00Z"));
        assertThat(issued.access().getJWTClaimsSet().getIssuer()).isEqualTo("https://shortlink.local");
        assertThat(issued.access().getJWTClaimsSet().getAudience()).containsExactly("shortlink-api");
    }
}
