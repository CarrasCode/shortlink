package com.shortlink.analytics;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.util.UUID;

@Repository
public class JdbcAnalyticsAggregateStore implements AnalyticsAggregateStore, AnalyticsAggregateReader {
    private final JdbcTemplate jdbc;

    public JdbcAnalyticsAggregateStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional
    public boolean record(AnalyticsObservation observation) {
        int lifetime = jdbc.update("""
                INSERT INTO link_analytics_lifetime(link_id, total_count)
                SELECT l.id, 1 FROM short_links l JOIN users u ON u.id = l.owner_id
                WHERE l.id=? AND l.owner_id=? AND u.verified_at IS NOT NULL
                ON CONFLICT (link_id) DO UPDATE SET total_count = link_analytics_lifetime.total_count + 1
                """, observation.linkId(), observation.ownerId());
        if (lifetime == 0) return false;
        jdbc.update("""
                INSERT INTO link_analytics_daily(link_id, observed_on, country_code, bot_label, total_count)
                SELECT l.id, ?, ?, ?, 1 FROM short_links l JOIN users u ON u.id = l.owner_id
                WHERE l.id=? AND l.owner_id=? AND u.verified_at IS NOT NULL
                ON CONFLICT (link_id, observed_on, country_code, bot_label)
                DO UPDATE SET total_count = link_analytics_daily.total_count + 1
                """, observation.utcDay(), observation.countryCode(), observation.botLabel(),
                observation.linkId(), observation.ownerId());
        return true;
    }

    @Override
    @Transactional
    public int purgeBefore(java.time.LocalDate firstRetainedDay) {
        return jdbc.update("DELETE FROM link_analytics_daily WHERE observed_on < ?", firstRetainedDay);
    }

    @Override
    @Transactional(readOnly = true)
    public long lifetimeTotal(UUID linkId) {
        return jdbc.query("SELECT total_count FROM link_analytics_lifetime WHERE link_id=?",
                rs -> rs.next() ? rs.getLong(1) : 0L, linkId);
    }

    @Override
    @Transactional(readOnly = true)
    public long dailyTotal(UUID linkId, LocalDate firstDay, LocalDate lastDay) {
        Long total = jdbc.queryForObject("SELECT COALESCE(sum(total_count), 0) FROM link_analytics_daily "
                + "WHERE link_id=? AND observed_on BETWEEN ? AND ?", Long.class, linkId, firstDay, lastDay);
        return total == null ? 0 : total;
    }
}
