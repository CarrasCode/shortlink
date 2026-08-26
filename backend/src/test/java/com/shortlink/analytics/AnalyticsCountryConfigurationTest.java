package com.shortlink.analytics;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shortlink.gateway.TrustedCaddyClientIpResolver;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class AnalyticsCountryConfigurationTest {
    private static final Path COUNTRY_DB = Path.of("src/test/resources/maxmind/GeoIP2-Country-Test.mmdb");
    private static final Path WRONG_DB = Path.of("src/test/resources/maxmind/GeoIP2-Anonymous-IP-Test.mmdb");
    private final AnalyticsConfiguration configuration = new AnalyticsConfiguration();
    private final TrustedCaddyClientIpResolver clientIps = new TrustedCaddyClientIpResolver(Set.of("10.0.0.5"));

    @TempDir Path temp;

    @Test
    void disabledStartsWithoutDatabaseAndNeverAccessesPath() {
        TransientCountryResolver resolver = configuration.transientCountryResolver(false, "/missing/db.mmdb", clientIps);

        assertThat(resolver.resolve("10.0.0.5", "81.2.69.160")).isEqualTo("ZZ");
    }

    @Test
    void enabledReaderResolvesCountryOnlyForTrustedPublicIpv4AndIpv6() {
        TransientCountryResolver resolver = configuration.transientCountryResolver(true, COUNTRY_DB.toString(), clientIps);

        assertThat(resolver.resolve("10.0.0.5", "81.2.69.160")).isEqualTo("GB");
        assertThat(resolver.resolve("10.0.0.5", "2001:218::1")).isEqualTo("JP");
        assertThat(resolver.resolve("10.0.0.6", "81.2.69.160")).isEqualTo("ZZ");
        assertThat(resolver.resolve("10.0.0.5", "10.0.0.1")).isEqualTo("ZZ");
        assertThat(resolver.resolve("10.0.0.5", "8.8.8.8")).isEqualTo("ZZ");
    }

    @Test
    void enabledFailsForMissingBlankUnreadableCorruptOrWrongEdition() throws Exception {
        Path corrupt = Files.writeString(temp.resolve("corrupt.mmdb"), "not an MMDB");
        Path unreadable = Files.writeString(temp.resolve("unreadable.mmdb"), "not readable");
        Files.setPosixFilePermissions(unreadable, PosixFilePermissions.fromString("-w-------"));

        assertStartupFailure(null);
        assertStartupFailure("  ");
        assertStartupFailure(temp.resolve("missing.mmdb").toString());
        assertStartupFailure(temp.toString());
        assertStartupFailure(unreadable.toString());
        assertStartupFailure(corrupt.toString());
        assertStartupFailure(WRONG_DB.toString());
    }

    private void assertStartupFailure(String path) {
        assertThatThrownBy(() -> configuration.transientCountryResolver(true, path, clientIps))
                .isInstanceOf(IllegalStateException.class);
    }
}
