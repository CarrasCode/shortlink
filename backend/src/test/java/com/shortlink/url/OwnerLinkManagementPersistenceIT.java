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

    @Test void ownerScopedKeysetFiltersAndLifecycleAreAtomic() {
        UUID owner=UUID.randomUUID(), foreign=UUID.randomUUID(); Instant now=Instant.now();
        jdbc.update("insert into users(id,email,password_hash,created_at) values(?,?,?,?)",owner,owner+"@x", "hash", java.sql.Timestamp.from(now));
        jdbc.update("insert into users(id,email,password_hash,created_at) values(?,?,?,?)",foreign,foreign+"@x", "hash", java.sql.Timestamp.from(now));
        add(owner,"Aaaaaaaa",now.minusSeconds(1),now.plusSeconds(100)); add(owner,"Bbbbbbbb",now.minusSeconds(2),now.minusSeconds(1)); add(owner,"Dddddddd",now.minusSeconds(3),now.plusSeconds(100)); add(foreign,"Cccccccc",now,now.plusSeconds(100));
        OwnerLinkPage page=store.list(owner,OwnerLinkFilter.ACTIVE,1,null,now); assertThat(page.items()).extracting(OwnerLinkView::code).containsExactly("Aaaaaaaa"); assertThat(page.nextCursor()).isNotBlank();
        var after=cursors.decode(page.nextCursor()); assertThat(store.list(owner,OwnerLinkFilter.ACTIVE,1,after,now).items()).extracting(OwnerLinkView::code).containsExactly("Dddddddd");
     assertThat(store.delete(owner,"Aaaaaaaa",now)).isTrue();
     var window=jdbc.queryForObject("select deleted_at,restore_until from short_links where owner_id=? and code=?",(rs,n)->new Instant[]{rs.getTimestamp(1).toInstant(),rs.getTimestamp(2).toInstant()},owner,"Aaaaaaaa");
     assertThat(Duration.between(window[0],window[1])).isEqualTo(Duration.ofDays(30));
     assertThat(store.delete(owner,"Aaaaaaaa",now.plusSeconds(1))).isTrue();
     assertThat(jdbc.queryForObject("select restore_until from short_links where owner_id=? and code=?",Instant.class,owner,"Aaaaaaaa")).isEqualTo(window[1]);
     assertThat(store.restore(owner,"Aaaaaaaa",now.plusSeconds(2))).isEqualTo(OwnerLinkStore.RestoreResult.RESTORED);
        assertThat(store.restore(owner,"Cccccccc",now)).isEqualTo(OwnerLinkStore.RestoreResult.NOT_FOUND);
    }
    private void add(UUID owner,String code,Instant created,Instant expiry) { jdbc.update("insert into short_links(id,code,destination,status,created_at,expires_at,owner_id) values(?,?,?,'ACTIVE',?,?,?)",UUID.randomUUID(),code,"https://x/"+code,java.sql.Timestamp.from(created),java.sql.Timestamp.from(expiry),owner); }
}
