package com.shortlink.url.infrastructure.persistence;

import com.shortlink.url.application.LinkCreationRateLimitDecision;
import com.shortlink.url.application.LinkCreationRateLimitStore;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class JdbcLinkCreationRateLimitStore implements LinkCreationRateLimitStore {
    private final JdbcTemplate jdbc;
    public JdbcLinkCreationRateLimitStore(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public LinkCreationRateLimitDecision consume(List<Bucket> buckets) {
        String values = tuples(4, buckets.size());
        Object[] args = buckets.stream().flatMap(b -> java.util.stream.Stream.of(
                b.kind(), b.key(), b.window(), b.limit())).toArray();
        jdbc.update("INSERT INTO link_creation_rate_limit_buckets(subject_kind,subject_key,window_kind,window_start,consumed) "
                + "SELECT kind,key,window_kind,date_bin(CASE window_kind WHEN 'MINUTE' THEN interval '1 minute' ELSE interval '1 day' END, "
                + "CURRENT_TIMESTAMP, timestamptz '1970-01-01 00:00:00Z'),0 FROM (VALUES " + values
                + ") requested(kind,key,window_kind,max_limit) ON CONFLICT DO NOTHING", args);

        String selectSql = "WITH requested(kind,key,window_kind,max_limit) AS (VALUES " + values + "), "
                + "prepared AS (SELECT r.*, date_bin(CASE r.window_kind WHEN 'MINUTE' THEN interval '1 minute' ELSE interval '1 day' END, "
                + "CURRENT_TIMESTAMP, timestamptz '1970-01-01 00:00:00Z') start, CURRENT_TIMESTAMP now FROM requested r) "
                + "SELECT b.subject_kind,b.subject_key,b.window_kind,b.consumed,p.max_limit,p.start,p.now "
                + "FROM prepared p JOIN link_creation_rate_limit_buckets b ON b.subject_kind=p.kind AND b.subject_key=p.key "
                + "AND b.window_kind=p.window_kind AND b.window_start=p.start ORDER BY b.subject_kind,b.subject_key,b.window_kind,b.window_start FOR UPDATE";
        List<Row> rows = jdbc.query(selectSql, (rs, n) -> new Row(rs.getString(1), rs.getString(2), rs.getString(3),
                rs.getLong(4), rs.getInt(5), rs.getTimestamp(6).toInstant(), rs.getTimestamp(7).toInstant()), args);
        boolean allowed = rows.stream().noneMatch(r -> r.consumed >= r.limit);
        long retry = rows.stream().filter(r -> r.consumed >= r.limit).mapToLong(r -> {
            long millis = java.time.Duration.between(r.now, r.start.plus(r.window.equals("MINUTE") ? Duration.ofMinutes(1) : Duration.ofDays(1))).toMillis();
            return Math.max(0, (millis + 999) / 1000);
        }).max().orElse(0);
        String predicates = IntStream.range(0, rows.size()).mapToObj(i -> "(?, ?, ?, ?)")
                .collect(Collectors.joining(", "));
        Object[] updateArgs = new Object[2 + rows.size() * 4];
        updateArgs[0] = allowed ? 1 : 0;
        updateArgs[1] = Timestamp.from(rows.get(0).now);
        int offset = 2;
        for (Row row : rows) {
            updateArgs[offset++] = row.kind;
            updateArgs[offset++] = row.key;
            updateArgs[offset++] = row.window;
            updateArgs[offset++] = Timestamp.from(row.start);
        }
        jdbc.update("UPDATE link_creation_rate_limit_buckets SET consumed=consumed+?, last_seen_at=? WHERE "
                + "(subject_kind,subject_key,window_kind,window_start) IN (" + predicates + ")", updateArgs);
        return new LinkCreationRateLimitDecision(allowed, retry);
    }

    private static String tuples(int columns, int count) {
        return IntStream.range(0, count)
                .mapToObj(i -> "(" + "?, ".repeat(columns - 1) + "?)")
                .collect(Collectors.joining(", "));
    }

    @Override
    @Transactional
    public int purge(Duration olderThan, int batchSize) {
        return jdbc.update("DELETE FROM link_creation_rate_limit_buckets WHERE ctid IN (SELECT ctid FROM link_creation_rate_limit_buckets WHERE last_seen_at < CURRENT_TIMESTAMP - ?::interval ORDER BY last_seen_at FOR UPDATE SKIP LOCKED LIMIT ?)", olderThan.toSeconds() + " seconds", batchSize);
    }
    private record Row(String kind, String key, String window, long consumed, int limit, Instant start, Instant now) { }
}
