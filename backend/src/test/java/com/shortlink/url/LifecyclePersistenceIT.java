package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shortlink.url.application.CreateLinkService;
import com.shortlink.url.infrastructure.persistence.JpaShortLinkStore;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import java.sql.Types;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.SqlParameterValue;
import java.time.ZoneOffset;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

@Testcontainers
@SpringBootTest
@AutoConfigureMockMvc
@Import(com.shortlink.identity.JwtTestConfiguration.class)
class LifecyclePersistenceIT {
    @Container static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"))
            .withDatabaseName("shortlink").withUsername("shortlink").withPassword("shortlink");
    @DynamicPropertySource static void database(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url", postgres::getJdbcUrl);
        r.add("spring.datasource.username", postgres::getUsername);
        r.add("spring.datasource.password", postgres::getPassword);
    }
    @Autowired JdbcTemplate jdbc;
    @Autowired CreateLinkService creator;
    @Autowired JpaShortLinkStore store;
    @Autowired MockMvc mvc;

    @Test
    void v4IsAdditiveAndRolloutGateUsesDeletedFixtureBeforeWrites() throws Exception {
        assertThat(jdbc.queryForObject("select count(*) from information_schema.columns where table_name='short_links' and column_name in ('deleted_at','restore_until')", Integer.class)).isEqualTo(2);
        assertThat(jdbc.queryForObject("select count(*) from pg_indexes where indexname in ('ix_short_links_owner_created_id','ix_short_links_owner_active_created_id')", Integer.class)).isEqualTo(2);
        var link = creator.create("https://example.com/lifecycle-" + UUID.randomUUID());
        Instant expiry = link.expiresAt();
        assertThatThrownBy(() -> jdbc.update("update short_links set deleted_at = current_timestamp, restore_until = null where code = ?", link.code()))
                .isInstanceOf(RuntimeException.class);
        assertThatThrownBy(() -> jdbc.update("update short_links set deleted_at = null, restore_until = current_timestamp + interval '30 days' where code = ?", link.code()))
                .isInstanceOf(RuntimeException.class);
        jdbc.update("update short_links set deleted_at = current_timestamp, restore_until = current_timestamp + interval '30 days' where code = ?", link.code());
        assertThat(jdbc.queryForObject("select count(*) from short_links where code = ? and restore_until = deleted_at + interval '30 days'", Integer.class, link.code()))
                .isEqualTo(1);
        mvc.perform(get("/" + link.code())).andExpect(status().isNotFound());
        assertThat(jdbc.queryForObject("select expires_at from short_links where code = ?", Instant.class, link.code()))
                 .isEqualTo(expiry.plusNanos(500).truncatedTo(ChronoUnit.MICROS));
    }

    @Test
    void deferredRestoreTriggerRejectsExpiredWindowAtCommit() {
        String code = "Tr" + UUID.randomUUID().toString().substring(0, 6);
        Instant created = Instant.now().minus(Duration.ofDays(32));
        jdbc.update("insert into short_links (id, code, destination, status, created_at, expires_at, deleted_at, restore_until) values (?, ?, ?, 'ACTIVE', ?, ?, ?, ?)",
                UUID.randomUUID(), code, "https://example.com/trigger",
                new SqlParameterValue(Types.TIMESTAMP_WITH_TIMEZONE, created.atOffset(ZoneOffset.UTC)),
                new SqlParameterValue(Types.TIMESTAMP_WITH_TIMEZONE, created.plus(Duration.ofDays(1)).atOffset(ZoneOffset.UTC)),
                new SqlParameterValue(Types.TIMESTAMP_WITH_TIMEZONE, created.plus(Duration.ofDays(1)).atOffset(ZoneOffset.UTC)),
                new SqlParameterValue(Types.TIMESTAMP_WITH_TIMEZONE, created.plus(Duration.ofDays(31)).atOffset(ZoneOffset.UTC)));
        assertThatThrownBy(() -> jdbc.update("update short_links set deleted_at = null, restore_until = null where code = ?", code))
                .isInstanceOf(RuntimeException.class);
    }
}
