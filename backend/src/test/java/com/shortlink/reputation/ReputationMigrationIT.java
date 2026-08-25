package com.shortlink.reputation;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

@Testcontainers
class ReputationMigrationIT {
    private static final java.util.Map<String,Integer> PRE_V9_CHECKSUMS = java.util.Map.of(
            "1",78787420,"2",-326568670,"3",126710302,"4",-1405258241,
            "5",-1371602991,"6",704247087,"7",-97041311,"8",-722173018);
    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(
            DockerImageName.parse("postgres:16-alpine"))
            .withStartupTimeout(Duration.ofMinutes(2));

    @Test
    void upgradesARealV8FixtureWithoutBackfillingReputationWork() {
        Flyway.configure().dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .locations("classpath:db/migration").target("8").load().migrate();
        var jdbc = new org.springframework.jdbc.core.JdbcTemplate(
                new org.springframework.jdbc.datasource.DriverManagerDataSource(
                        postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword()));
        assertThat(checksums(jdbc)).isEqualTo(PRE_V9_CHECKSUMS);
        java.util.UUID linkId=java.util.UUID.randomUUID();
        jdbc.update("INSERT INTO short_links(id,code,destination,status,created_at,expires_at) VALUES(?, 'PreV9abc','https://fixture.test','ACTIVE',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP + INTERVAL '1 day')",linkId);
        Flyway.configure().dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .locations("classpath:db/migration").load().migrate();
        var upgradedChecksums=checksums(jdbc);
        assertThat(upgradedChecksums).containsAllEntriesOf(PRE_V9_CHECKSUMS).containsKeys("9","10");
        assertThat(upgradedChecksums.get("9")).isNotNull();
        assertThat(upgradedChecksums.get("10")).isNotNull();
        assertThat(jdbc.queryForObject("select count(*) from flyway_schema_history where version = '9'", Integer.class))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from information_schema.tables where table_name = 'url_reputation_reviews'", Integer.class))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from information_schema.tables where table_name = 'url_reputation_review_jobs'", Integer.class))
                .isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from short_links where id = ?",Integer.class,linkId)).isEqualTo(1);
        assertThat(jdbc.queryForObject("select count(*) from url_reputation_reviews where link_id = ?",Integer.class,linkId)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from url_reputation_review_jobs where link_id = ?",Integer.class,linkId)).isZero();
    }

    private static java.util.Map<String,Integer> checksums(org.springframework.jdbc.core.JdbcTemplate jdbc) {
        return jdbc.query("select version,checksum from flyway_schema_history where version is not null order by installed_rank", rs -> {
            var checksums=new java.util.LinkedHashMap<String,Integer>();
            while(rs.next()) checksums.put(rs.getString(1),rs.getInt(2));
            return checksums;
        });
    }
}
