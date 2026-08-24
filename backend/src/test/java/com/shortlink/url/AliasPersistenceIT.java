package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import com.shortlink.identity.JwtTestConfiguration;
import com.shortlink.url.application.AliasCanonicalConflictException;
import com.shortlink.url.application.CodeCollision;
import com.shortlink.url.application.CreateLinkService;
import com.shortlink.url.application.LinkNotFoundException;
import com.shortlink.url.application.OwnerLinkFilter;
import com.shortlink.url.application.OwnerLinkStore;
import com.shortlink.url.application.ResolveLinkService;
import com.shortlink.url.domain.ShortLink;
import com.shortlink.url.domain.ShortLinkStatus;
import com.shortlink.url.infrastructure.persistence.JpaShortLinkStore;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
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
@Import(JwtTestConfiguration.class)
class AliasPersistenceIT {
    @Container static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"))
            .withDatabaseName("shortlink").withUsername("shortlink").withPassword("shortlink")
            .withStartupTimeout(Duration.ofMinutes(2));
    @DynamicPropertySource static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired CreateLinkService creator;
    @Autowired ResolveLinkService resolver;
    @Autowired JpaShortLinkStore store;
    @Autowired OwnerLinkStore ownerLinks;
    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc mvc;

    @Test
    void atomicallyReservesBothIdentifiersAndResolvesAliasCaseInsensitively() throws Exception {
        UUID owner = verifiedOwner();
        ShortLink link = creator.create("https://example.com/alias", owner, "My-Story");

        assertThat(link.aliasDisplay()).isEqualTo("My-Story");
        assertThat(jdbc.queryForList(
                "select kind from short_link_identifier_reservations where short_link_id=? order by kind",
                String.class, link.id())).containsExactly("ALIAS", "GENERATED");
        assertThat(resolver.resolveAlias("my-story").id()).isEqualTo(link.id());
        assertThat(resolver.resolveAlias("MY-STORY").id()).isEqualTo(link.id());
        mvc.perform(get("/r/mY-sToRy")).andExpect(status().isFound())
                .andExpect(header().string("Location", "https://example.com/alias"));
        assertThat(ownerLinks.list(owner, OwnerLinkFilter.ACTIVE, 20, null, null, Instant.now()).items().getFirst())
                .satisfies(view -> {
                    assertThat(view.alias()).isEqualTo("My-Story");
                    assertThat(view.shortUrl()).isEqualTo("https://shortlink.local/r/My-Story");
                });
    }

    @Test
    void conflictsAcrossAliasAndGeneratedCanonicalFormsAndNeverReusesTombstones() throws Exception {
        UUID owner = verifiedOwner();
        ShortLink link = creator.create("https://example.com/original", owner, "Tomb-Stn");
        assertThat(ownerLinks.delete(owner, link.code(), Instant.now())).isTrue();
        assertThatThrownBy(() -> resolver.resolveAlias("tomb-stn")).isInstanceOf(LinkNotFoundException.class);
        mvc.perform(get("/r/tomb-stn")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("LINK_NOT_FOUND"));
        assertThatThrownBy(() -> creator.create("https://example.com/reuse", verifiedOwner(), "TOMB-STN"))
                .isInstanceOf(AliasCanonicalConflictException.class);

        Instant now = Instant.now();
        ShortLink generatedConflict = new ShortLink(UUID.randomUUID(), "TOMB-STN", "https://example.com/generated",
                ShortLinkStatus.ACTIVE, now, now.plusSeconds(60));
        assertThatThrownBy(() -> store.insert(generatedConflict)).isInstanceOf(CodeCollision.class);
        assertThat(jdbc.queryForObject(
                "select count(*) from short_link_identifier_reservations where canonical_form='tomb-stn'",
                Integer.class)).isOne();
        assertThat(ownerLinks.restore(owner, link.code(), Instant.now())).isEqualTo(OwnerLinkStore.RestoreResult.RESTORED);
        assertThat(resolver.resolveAlias("TOMB-STN").id()).isEqualTo(link.id());
        mvc.perform(get("/r/TOMB-STN")).andExpect(status().isFound());
    }

    @Test
    void expiredMissingAndMalformedAliasesUseThePublicLifecycleContract() throws Exception {
        ShortLink link = creator.create("https://example.com/expired", verifiedOwner(), "Gone-Soon");
        Instant now = Instant.now();
        jdbc.update("update short_links set created_at=?,expires_at=? where id=?",
                java.sql.Timestamp.from(now.minusSeconds(120)), java.sql.Timestamp.from(now.minusSeconds(60)), link.id());

        mvc.perform(get("/r/gone-soon")).andExpect(status().isGone())
                .andExpect(jsonPath("$.code").value("LINK_EXPIRED"));
        mvc.perform(get("/r/not-found")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("LINK_NOT_FOUND"));
        mvc.perform(get("/r/not/one-segment")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("LINK_NOT_FOUND"));
    }

    @Test
    void databaseRejectsAliasRenameAndRemoval() {
        UUID owner = verifiedOwner();
        ShortLink link = creator.create("https://example.com/immutable", owner, "Keep-Me");
        assertThatThrownBy(() -> jdbc.update(
                "update short_links set alias_display=null,alias_canonical=null where id=?", link.id()))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class)
                .rootCause().hasMessageContaining("short link aliases are immutable");
    }

    @Test
    void migrationSeedsOneReservationWithoutChangingHistoricalCaseFoldDuplicates() {
        String schema = "alias_history_" + UUID.randomUUID().toString().replace("-", "");
        var dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        org.flywaydb.core.Flyway.configure().dataSource(dataSource).schemas(schema).defaultSchema(schema)
                .target("4").load().migrate();
        JdbcTemplate historical = new JdbcTemplate(dataSource);
        historical.execute("set search_path to " + schema);
        Instant created = Instant.parse("2026-01-01T00:00:00Z");
        for (String code : new String[]{"AbCd1234", "abcd1234"}) {
            historical.update("insert into " + schema + ".short_links(id,code,destination,status,created_at,expires_at) values(?,?,?,'ACTIVE',?,?)",
                    UUID.randomUUID(), code, "https://example.com/" + code,
                    java.sql.Timestamp.from(created), java.sql.Timestamp.from(created.plusSeconds(60)));
        }

        org.flywaydb.core.Flyway.configure().dataSource(dataSource).schemas(schema).defaultSchema(schema).load().migrate();

        assertThat(historical.queryForObject("select count(*) from " + schema + ".short_links", Integer.class)).isEqualTo(2);
        assertThat(historical.queryForObject("select count(*) from " + schema + ".short_link_identifier_reservations where canonical_form='abcd1234'", Integer.class)).isOne();
    }

    private UUID verifiedOwner() {
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();
        jdbc.update("insert into users(id,email,password_hash,verified_at,created_at) values(?,?,?,?,?)",
                id, id + "@example.com", "hash", java.sql.Timestamp.from(now), java.sql.Timestamp.from(now));
        return id;
    }
}
