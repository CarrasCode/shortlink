package com.shortlink.analytics;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcAnalyticsOwnerLinkReader implements AnalyticsOwnerLinkReader {
    private final JdbcTemplate jdbc;
    public JdbcAnalyticsOwnerLinkReader(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Override
    public Optional<UUID> find(UUID owner, String code) {
        return jdbc.query("SELECT l.id FROM short_links l JOIN users u ON u.id=l.owner_id "
                        + "WHERE l.owner_id=? AND l.code=? AND u.verified_at IS NOT NULL",
                rs -> rs.next() ? Optional.of((UUID) rs.getObject(1)) : Optional.empty(), owner, code);
    }
}
