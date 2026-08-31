package com.shortlink.url;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.shortlink.url.application.*;
import com.shortlink.identity.JwtTestConfiguration;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

@Testcontainers
@SpringBootTest
@Import(JwtTestConfiguration.class)
class OwnerLinkManagementPersistenceIT {
    @Container static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));
    @DynamicPropertySource static void database(DynamicPropertyRegistry r) { r.add("spring.datasource.url", postgres::getJdbcUrl); r.add("spring.datasource.username", postgres::getUsername); r.add("spring.datasource.password", postgres::getPassword); }
    @Autowired JdbcTemplate jdbc; @Autowired OwnerLinkStore store; @Autowired OwnerLinkCursorCodec cursors;
    @Autowired org.springframework.transaction.PlatformTransactionManager transactionManager;

    @org.junit.jupiter.api.BeforeEach void cleanFixtures() {
        jdbc.update("delete from url_reputation_review_audit"); jdbc.update("delete from url_reputation_review_attempts");
        jdbc.update("delete from url_reputation_review_jobs"); jdbc.update("delete from url_reputation_reviews");
        jdbc.update("delete from short_link_identifier_reservations"); jdbc.update("delete from short_links"); jdbc.update("delete from users");
    }

    @Test void ownerScopedKeysetFiltersAndLifecycleAreAtomic() {
        UUID owner=UUID.randomUUID(), foreign=UUID.randomUUID(); Instant now=Instant.now();
        jdbc.update("insert into users(id,email,password_hash,created_at) values(?,?,?,?)",owner,owner+"@x", "hash", java.sql.Timestamp.from(now));
        jdbc.update("insert into users(id,email,password_hash,created_at) values(?,?,?,?)",foreign,foreign+"@x", "hash", java.sql.Timestamp.from(now));
        add(owner,"Aaaaaaaa",now.minusSeconds(1),now.plusSeconds(100)); add(owner,"Bbbbbbbb",now.minusSeconds(2),now.minusSeconds(1)); add(owner,"Dddddddd",now.minusSeconds(3),now.plusSeconds(100)); add(owner,"Permnent",now.minusSeconds(4),null); add(foreign,"Cccccccc",now,now.plusSeconds(100));
        OwnerLinkPage page=store.list(owner,OwnerLinkFilter.ACTIVE,2,null,null,now); assertThat(page.items()).extracting(OwnerLinkView::code).containsExactly("Aaaaaaaa","Dddddddd"); assertThat(page.nextCursor()).isNotBlank();
        var after=cursors.decode(page.nextCursor());
        OwnerLinkPage next=store.list(owner,OwnerLinkFilter.ACTIVE,2,null,after,now);
        assertThat(next.items()).extracting(OwnerLinkView::code).containsExactly("Permnent");
        assertThat(next.items().getFirst().expiresAt()).isNull();
        assertThat(next.items().getFirst().status()).isEqualTo(com.shortlink.url.domain.ShortLinkStatus.ACTIVE);
        assertThat(store.list(owner,OwnerLinkFilter.EXPIRED,20,null,null,now).items())
                .extracting(OwnerLinkView::code).containsExactly("Bbbbbbbb");
     assertThat(store.delete(owner,"Aaaaaaaa",now)).isTrue();
     var window=jdbc.queryForObject("select deleted_at,restore_until from short_links where owner_id=? and code=?",(rs,n)->new Instant[]{rs.getTimestamp(1).toInstant(),rs.getTimestamp(2).toInstant()},owner,"Aaaaaaaa");
     assertThat(Duration.between(window[0],window[1])).isEqualTo(Duration.ofDays(30));
     assertThat(store.delete(owner,"Aaaaaaaa",now.plusSeconds(1))).isTrue();
     assertThat(jdbc.queryForObject("select restore_until from short_links where owner_id=? and code=?",Instant.class,owner,"Aaaaaaaa")).isEqualTo(window[1]);
     assertThat(store.restore(owner,"Aaaaaaaa",now.plusSeconds(2))).isEqualTo(OwnerLinkStore.RestoreResult.RESTORED);
        assertThat(store.restore(owner,"Cccccccc",now)).isEqualTo(OwnerLinkStore.RestoreResult.NOT_FOUND);
    }
    private void add(UUID owner,String code,Instant created,Instant expiry) { jdbc.update("insert into short_links(id,code,destination,status,created_at,expires_at,owner_id) values(?,?,?,'ACTIVE',?,?,?)",UUID.randomUUID(),code,"https://x/"+code,java.sql.Timestamp.from(created),expiry==null?null:java.sql.Timestamp.from(expiry),owner); }

    @Test void staleCursorSkipsDeletedAnchorAndNewerInsert() {
        UUID owner = UUID.randomUUID(); Instant now = Instant.parse("2026-01-10T00:00:00Z");
        addUser(owner, now);
        String anchorCode = code(), nextCode = code(), lastCode = code(), newerCode = code();
        add(owner, anchorCode, now.minusSeconds(1), now.plusSeconds(100));
        add(owner, nextCode, now.minusSeconds(2), now.plusSeconds(100));
        add(owner, lastCode, now.minusSeconds(3), now.plusSeconds(100));
        OwnerLinkPage first = store.list(owner, OwnerLinkFilter.ACTIVE, 1, null, null, now);
        var anchor = cursors.decode(first.nextCursor());
        assertThat(store.delete(owner, anchorCode, now)).isTrue();
        add(owner, newerCode, now, now.plusSeconds(100));
        assertThat(store.list(owner, OwnerLinkFilter.ACTIVE, 1, null, anchor, now).items())
                .extracting(OwnerLinkView::code).containsExactly(nextCode);
    }

    @Test void searchesAllOwnerLinksByAliasCodeAndDestinationWithFiltersAndPagination() {
        UUID owner = UUID.randomUUID(), foreign = UUID.randomUUID();
        Instant now = Instant.parse("2026-01-10T00:00:00Z");
        addUser(owner, now); addUser(foreign, now);
        add(owner, "CodeHit1", now.minusSeconds(1), now.plusSeconds(100));
        addAlias(owner, "Alias001", "My-Story", now.minusSeconds(2), now.plusSeconds(100));
        add(owner, "DestHit1", now.minusSeconds(3), now.minusSeconds(1));
        jdbc.update("update short_links set destination=? where owner_id=? and code=?", "https://example.com/special-destination", owner, "DestHit1");
        add(foreign, "Foreign1", now, now.plusSeconds(100));
        jdbc.update("update short_links set destination=? where owner_id=? and code=?", "https://example.com/special-destination", foreign, "Foreign1");

        assertThat(store.list(owner, OwnerLinkFilter.ALL, 20, "codehit1", null, now).items())
                .extracting(OwnerLinkView::code).containsExactly("CodeHit1");
        assertThat(store.list(owner, OwnerLinkFilter.ALL, 20, "my-story", null, now).items())
                .extracting(OwnerLinkView::code).containsExactly("Alias001");
        assertThat(store.list(owner, OwnerLinkFilter.EXPIRED, 20, "special-destination", null, now).items())
                .extracting(OwnerLinkView::code).containsExactly("DestHit1");
        assertThat(store.list(owner, OwnerLinkFilter.ACTIVE, 20, "special-destination", null, now).items()).isEmpty();

        jdbc.update("update short_links set destination=? where owner_id=? and code in (?,?)", "https://example.com/paged", owner, "CodeHit1", "Alias001");
        OwnerLinkPage first = store.list(owner, OwnerLinkFilter.ACTIVE, 1, "paged", null, now);
        assertThat(first.items()).hasSize(1);
        assertThat(cursors.decode(first.nextCursor()).query()).isEqualTo("paged");
        assertThat(store.list(owner, OwnerLinkFilter.ACTIVE, 1, "paged", cursors.decode(first.nextCursor()), now).items()).hasSize(1);
    }

    @Test void treatsSqlWildcardCharactersAsLiteralSearchText() {
        UUID owner = UUID.randomUUID(); Instant now = Instant.parse("2026-01-10T00:00:00Z");
        addUser(owner, now);
        add(owner, "Literal1", now.minusSeconds(1), now.plusSeconds(100));
        add(owner, "Ordinary", now.minusSeconds(2), now.plusSeconds(100));
        jdbc.update("update short_links set destination=? where owner_id=? and code=?", "https://example.com/100%_literal", owner, "Literal1");
        assertThat(store.list(owner, OwnerLinkFilter.ACTIVE, 20, "%_", null, now).items())
                .extracting(OwnerLinkView::code).containsExactly("Literal1");
    }

    @Test void projectsOnlyTheOwnerReviewAndLeavesHistoricalLinksNull() {
        UUID owner = UUID.randomUUID(), foreign = UUID.randomUUID();
        Instant now = Instant.parse("2026-01-10T00:00:00Z");
        addUser(owner, now); addUser(foreign, now);
        add(owner, "Review01", now.minusSeconds(1), now.plusSeconds(100));
        add(owner, "History1", now.minusSeconds(2), now.plusSeconds(100));
        add(foreign, "Foreign1", now.minusSeconds(3), now.plusSeconds(100));
        UUID reviewedId = jdbc.queryForObject("select id from short_links where owner_id=? and code=?", UUID.class, owner, "Review01");
        UUID foreignId = jdbc.queryForObject("select id from short_links where owner_id=? and code=?", UUID.class, foreign, "Foreign1");
        jdbc.update("insert into url_reputation_reviews(link_id,status,checked_at) values(?, 'BLOCKED', ?)", reviewedId, java.sql.Timestamp.from(now));
        jdbc.update("insert into url_reputation_reviews(link_id,status) values(?, 'REVIEWED')", foreignId);

        var countingJdbc = new CountingJdbcTemplate(java.util.Objects.requireNonNull(jdbc.getDataSource()));
        var batchedStore = new com.shortlink.url.infrastructure.persistence.JdbcOwnerLinkStore(countingJdbc, cursors,
                new com.shortlink.url.infrastructure.configuration.UrlProperties(Duration.ofDays(30), "https://shortlink.local"));
        OwnerLinkPage page = batchedStore.list(owner, OwnerLinkFilter.ALL, 20, null, null, now);
        var byCode = new java.util.HashMap<String, com.shortlink.reputation.application.ReputationOwnerProjection>();
        page.items().forEach(item -> byCode.put(item.code(), item.reputation()));
        assertThat(byCode.get("Review01").status()).isEqualTo(com.shortlink.reputation.domain.ReputationStatus.BLOCKED);
        assertThat(byCode.get("Review01").checkedAt()).isEqualTo(now);
        assertThat(byCode.get("History1")).isNull();
        assertThat(byCode).doesNotContainKey("Foreign1");
        assertThat(countingJdbc.queries).isEqualTo(1);
    }

    @Test void competingDeleteAndRestoreResolveByCommitOrder() throws Exception {
        UUID owner = UUID.randomUUID(); Instant now = Instant.parse("2026-01-10T00:00:00Z");
        addUser(owner, now); add(owner, "Rrrrrrrr", now.minusSeconds(1), now.plusSeconds(100));
        var deleteLocked = new java.util.concurrent.CountDownLatch(1);
        var allowDeleteCommit = new java.util.concurrent.CountDownLatch(1);
        var restoreStarted = new java.util.concurrent.CountDownLatch(1);
        var delete = java.util.concurrent.CompletableFuture.runAsync(() -> new TransactionTemplate(transactionManager).executeWithoutResult(tx -> {
            jdbc.queryForObject("select id from short_links where owner_id=? and code=? for update", UUID.class, owner, "Rrrrrrrr");
            deleteLocked.countDown(); await(allowDeleteCommit);
            jdbc.update("update short_links s set deleted_at=stamp.deleted_at, restore_until=stamp.deleted_at+interval '30 days' from (select clock_timestamp() deleted_at) stamp where s.owner_id=? and s.code=?", owner, "Rrrrrrrr");
        }));
        deleteLocked.await();
        var restore = java.util.concurrent.CompletableFuture.supplyAsync(() -> { restoreStarted.countDown(); return store.restore(owner, "Rrrrrrrr", now); });
        restoreStarted.await(); allowDeleteCommit.countDown(); delete.join();
        assertThat(restore.join()).isEqualTo(OwnerLinkStore.RestoreResult.RESTORED);
        assertThat(jdbc.queryForObject("select deleted_at from short_links where owner_id=? and code=?", java.sql.Timestamp.class, owner, "Rrrrrrrr")).isNull();
    }

    @Test void persistedExpiredRestoreWindowRejectsCommit() {
        UUID owner = UUID.randomUUID(); Instant created = Instant.parse("2025-01-01T00:00:00Z");
        Instant deleted = Instant.parse("2026-01-01T00:00:00Z");
        addUser(owner, created); add(owner, "Eeeeeeee", created, created.plusSeconds(100));
        jdbc.update("update short_links set deleted_at=?, restore_until=? where owner_id=? and code=?",
                java.sql.Timestamp.from(deleted), java.sql.Timestamp.from(deleted.plus(Duration.ofDays(30))), owner, "Eeeeeeee");
        assertThatThrownBy(() -> new TransactionTemplate(transactionManager).executeWithoutResult(tx ->
                jdbc.update("update short_links set deleted_at=null, restore_until=null where owner_id=? and code=?", owner, "Eeeeeeee")))
                .isInstanceOf(org.springframework.orm.jpa.JpaSystemException.class)
                .satisfies(thrown -> {
                    Throwable root = thrown;
                    while (root.getCause() != null) root = root.getCause();
                    assertThat(root).hasMessageContaining("short link restore window has expired");
                });
        assertThat(jdbc.queryForObject("select deleted_at from short_links where owner_id=? and code=?", java.sql.Timestamp.class, owner, "Eeeeeeee")).isNotNull();
    }

    private void addUser(UUID id, Instant created) {
        jdbc.update("insert into users(id,email,password_hash,created_at) values(?,?,?,?)", id, id + "@x", "hash", java.sql.Timestamp.from(created));
    }
    private void addAlias(UUID owner, String code, String alias, Instant created, Instant expiry) {
        jdbc.update("insert into short_links(id,code,destination,status,created_at,expires_at,owner_id,alias_display,alias_canonical) values(?,?,?,'ACTIVE',?,?,?,?,?)",
                UUID.randomUUID(), code, "https://x/" + code, java.sql.Timestamp.from(created),
                java.sql.Timestamp.from(expiry), owner, alias, alias.toLowerCase(Locale.ROOT));
    }
    private static void await(java.util.concurrent.CountDownLatch latch) {
        try { latch.await(); } catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new RuntimeException(e); }
    }
    private static final class CountingJdbcTemplate extends JdbcTemplate {
        private int queries;
        private CountingJdbcTemplate(javax.sql.DataSource dataSource) { super(dataSource); }
        @Override public <T> java.util.List<T> query(String sql, org.springframework.jdbc.core.RowMapper<T> mapper, Object... args) {
            queries++;
            return super.query(sql, mapper, args);
        }
    }
    private static String code() { return UUID.randomUUID().toString().replace("-", "").substring(0, 8); }
}
