package com.shortlink.url.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import com.shortlink.url.application.LinkCreationRateLimitStore.Bucket;
import java.sql.ResultSet;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

class JdbcLinkCreationRateLimitStoreTest {
    private static final Instant NOW = Instant.parse("2026-01-01T00:00:42Z");
    private static final Instant MINUTE = Instant.parse("2026-01-01T00:00:00Z");

    @Test
    void buildsOneParenthesizedTuplePerBucketAndUsesUtcFixedWindows() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        stubRows(jdbc,
                new StubRow("OWNER", "owner", "MINUTE", 0, 20, MINUTE),
                new StubRow("OWNER", "owner", "DAY", 0, 500, MINUTE));

        new JdbcLinkCreationRateLimitStore(jdbc).consume(List.of(
                new Bucket("OWNER", "owner", "MINUTE", 20),
                new Bucket("OWNER", "owner", "DAY", 500)));

        var sql = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(jdbc, org.mockito.Mockito.times(2)).update(sql.capture(), any(Object[].class));
        var updateSql = String.join("\n", sql.getAllValues());
        assertThat(updateSql).contains("VALUES (?, ?, ?, ?), (?, ?, ?, ?)");
        assertThat(updateSql).contains("date_bin");
        assertThat(updateSql).contains("CURRENT_TIMESTAMP");
        assertThat(updateSql).contains("interval '1 minute'");
        assertThat(updateSql).contains("interval '1 day'");
        assertThat(updateSql).contains("timestamptz '1970-01-01 00:00:00Z'");
        var selectSql = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(jdbc).query(selectSql.capture(), any(RowMapper.class), any(Object[].class));
        assertThat(selectSql.getValue()).contains("ORDER BY b.subject_kind,b.subject_key,b.window_kind,b.window_start FOR UPDATE");
    }

    @Test
    void deniesAtomicallyWhenAnyLockedBucketIsExhausted() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        stubRows(jdbc,
                new StubRow("OWNER", "owner", "MINUTE", 20, 20, MINUTE),
                new StubRow("OWNER", "owner", "DAY", 10, 500, MINUTE));

        var decision = new JdbcLinkCreationRateLimitStore(jdbc).consume(List.of(
                new Bucket("OWNER", "owner", "MINUTE", 20),
                new Bucket("OWNER", "owner", "DAY", 500)));

        assertThat(decision.allowed()).isFalse();
        var sql = org.mockito.ArgumentCaptor.forClass(String.class);
        var args = org.mockito.ArgumentCaptor.forClass(Object[].class);
        verify(jdbc, org.mockito.Mockito.times(2)).update(sql.capture(), args.capture());
        assertThat(args.getAllValues().get(1)[0]).isEqualTo(0);
        assertThat(sql.getAllValues().get(1))
                .contains("(subject_kind,subject_key,window_kind,window_start) IN ((?, ?, ?, ?), (?, ?, ?, ?))");
        assertThat(args.getAllValues().get(1)).containsExactly(
                0, Timestamp.from(NOW), "OWNER", "owner", "MINUTE", Timestamp.from(MINUTE),
                "OWNER", "owner", "DAY", Timestamp.from(MINUTE));
    }

    @Test
    void commitsAnAllowedAttemptWithOneConditionalIncrement() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        stubRows(jdbc, new StubRow("OWNER", "owner", "MINUTE", 19, 20, MINUTE));

        var decision = new JdbcLinkCreationRateLimitStore(jdbc).consume(List.of(
                new Bucket("OWNER", "owner", "MINUTE", 20)));

        assertThat(decision.allowed()).isTrue();
        var sql = org.mockito.ArgumentCaptor.forClass(String.class);
        var args = org.mockito.ArgumentCaptor.forClass(Object[].class);
        verify(jdbc, org.mockito.Mockito.times(2)).update(sql.capture(), args.capture());
        assertThat(sql.getAllValues().get(1)).contains("consumed=consumed+?");
        assertThat(sql.getAllValues().get(1)).contains("(subject_kind,subject_key,window_kind,window_start) IN ((?, ?, ?, ?))");
        assertThat(args.getAllValues().get(1)[0]).isEqualTo(1);

        var method = JdbcLinkCreationRateLimitStore.class.getDeclaredMethod("consume", List.class);
        assertThat(method.getAnnotation(Transactional.class).propagation()).isEqualTo(Propagation.REQUIRES_NEW);
    }

    private static void stubRows(JdbcTemplate jdbc, StubRow... rows) throws Exception {
        doAnswer(invocation -> {
            RowMapper<?> mapper = invocation.getArgument(1);
            var mapped = new java.util.ArrayList<>();
            for (int i = 0; i < rows.length; i++) {
                ResultSet rs = mock(ResultSet.class);
                StubRow row = rows[i];
                org.mockito.Mockito.when(rs.getString(1)).thenReturn(row.kind());
                org.mockito.Mockito.when(rs.getString(2)).thenReturn(row.key());
                org.mockito.Mockito.when(rs.getString(3)).thenReturn(row.window());
                org.mockito.Mockito.when(rs.getLong(4)).thenReturn(row.consumed());
                org.mockito.Mockito.when(rs.getInt(5)).thenReturn(row.limit());
                org.mockito.Mockito.when(rs.getTimestamp(6)).thenReturn(Timestamp.from(row.start()));
                org.mockito.Mockito.when(rs.getTimestamp(7)).thenReturn(Timestamp.from(NOW));
                mapped.add(mapper.mapRow(rs, i));
            }
            return mapped;
        }).when(jdbc).query(anyString(), any(RowMapper.class), any(Object[].class));
    }

    private record StubRow(String kind, String key, String window, long consumed, int limit, Instant start) { }
}
