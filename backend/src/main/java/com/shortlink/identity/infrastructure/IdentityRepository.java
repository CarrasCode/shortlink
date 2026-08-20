package com.shortlink.identity.infrastructure;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.Duration;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.ResultSetExtractor;
import org.springframework.stereotype.Repository;
import com.shortlink.identity.application.IdentityService;

@Repository
public class IdentityRepository {
    private final JdbcTemplate jdbc;
    public IdentityRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }
    public UUID register(String email, String hash, Instant now) {
        UUID id = UUID.randomUUID();
        try { jdbc.update("INSERT INTO users(id,email,password_hash,created_at) VALUES (?,?,?,?)", id, email, hash, Timestamp.from(now)); return id; }
        catch (DuplicateKeyException duplicate) { return null; }
    }
    public UUID user(String email) { return jdbc.query("SELECT id FROM users WHERE email=?", rs -> rs.next() ? (UUID) rs.getObject(1) : null, email); }
    public boolean verified(String email) { return Boolean.TRUE.equals(jdbc.query("SELECT verified_at IS NOT NULL FROM users WHERE email=?", rs -> rs.next() && rs.getBoolean(1), email)); }
    public boolean verified(UUID user) { return Boolean.TRUE.equals(jdbc.query("SELECT verified_at IS NOT NULL FROM users WHERE id=?", rs -> rs.next() && rs.getBoolean(1), user)); }
    public IdentityService.Profile profile(UUID user) { return jdbc.query("SELECT email,verified_at IS NOT NULL FROM users WHERE id=?", rs -> rs.next() ? new IdentityService.Profile(rs.getString(1),rs.getBoolean(2)) : null, user); }
    public UserCredentials credentials(String email) {
        return jdbc.query("SELECT id,password_hash,verified_at,auth_epoch FROM users WHERE email=?", rs -> rs.next()
                ? new UserCredentials((UUID) rs.getObject(1), rs.getString(2), rs.getTimestamp(3) != null, rs.getLong(4)) : null, email);
    }
    public long epoch(UUID user) { return jdbc.queryForObject("SELECT auth_epoch FROM users WHERE id=?", Long.class, user); }
    public UUID createSession(UUID user, UUID family, String hash, Instant now) {
        UUID id=UUID.randomUUID(); jdbc.update("INSERT INTO refresh_sessions(id,user_id,family_id,token_hash,created_at) VALUES(?,?,?,?,?)", id,user,family,hash,Timestamp.from(now)); return id;
    }
    public Rotation rotate(String hash, String replacementHash, Instant now) {
        return jdbc.query("UPDATE refresh_sessions SET rotated_at=? WHERE token_hash=? AND rotated_at IS NULL AND revoked_at IS NULL RETURNING id,user_id,family_id", (ResultSetExtractor<Rotation>) rs -> {
            if (!rs.next()) return null;
            UUID id=(UUID)rs.getObject(1), user=(UUID)rs.getObject(2), family=(UUID)rs.getObject(3); UUID replacement=createSession(user,family,replacementHash,now);
            jdbc.update("UPDATE refresh_sessions SET replacement_id=? WHERE id=?",replacement,id); return new Rotation(id,user,family,replacement);
        },Timestamp.from(now),hash);
    }
    public boolean rotated(String hash) { return Boolean.TRUE.equals(jdbc.query("SELECT rotated_at IS NOT NULL AND revoked_at IS NULL FROM refresh_sessions WHERE token_hash=?", rs -> rs.next() && rs.getBoolean(1), hash)); }
    public boolean sessionExists(String hash) { return Boolean.TRUE.equals(jdbc.query("SELECT 1 FROM refresh_sessions WHERE token_hash=? AND revoked_at IS NULL AND rotated_at IS NULL", (ResultSetExtractor<Boolean>) rs -> rs.next(), hash)); }
    public void revokeAll(UUID user, Instant now) { jdbc.update("UPDATE refresh_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL",Timestamp.from(now),user); jdbc.update("UPDATE users SET auth_epoch=auth_epoch+1 WHERE id=?",user); }
    public record UserCredentials(UUID id,String passwordHash,boolean verified,long epoch) { }
    public record Rotation(UUID previous,UUID user,UUID family,UUID replacement) { }
    public boolean issue(UUID user, String purpose, String hash, Instant expires, Instant now) {
        jdbc.update("INSERT INTO auth_action_tokens(id,user_id,purpose,token_hash,expires_at,created_at) VALUES(?,?,?,?,?,?)", UUID.randomUUID(), user, purpose, hash, Timestamp.from(expires), Timestamp.from(now));
        return true;
    }
    public UUID consume(String hash, String purpose, Instant now) {
        return jdbc.query("UPDATE auth_action_tokens SET consumed_at=? WHERE token_hash=? AND purpose=? AND consumed_at IS NULL AND expires_at>? RETURNING user_id", rs -> rs.next() ? (UUID) rs.getObject(1) : null, Timestamp.from(now), hash, purpose, Timestamp.from(now));
    }
    public boolean verify(UUID user, Instant now) { return jdbc.update("UPDATE users SET verified_at=? WHERE id=? AND verified_at IS NULL", Timestamp.from(now), user) == 1; }
    public boolean reset(UUID user, String hash) { return jdbc.update("UPDATE users SET password_hash=?,auth_epoch=auth_epoch+1 WHERE id=?", hash, user) == 1; }
    public boolean abuseAllowed(String key, Instant now, int max, Duration window) {
        Instant start = now.minus(window);
        return Boolean.TRUE.equals(jdbc.query("INSERT INTO auth_abuse_buckets(bucket_key,window_started,attempts) VALUES(?,?,1) ON CONFLICT(bucket_key) DO UPDATE SET attempts=CASE WHEN auth_abuse_buckets.window_started < ? THEN 1 ELSE auth_abuse_buckets.attempts+1 END, window_started=CASE WHEN auth_abuse_buckets.window_started < ? THEN ? ELSE auth_abuse_buckets.window_started END RETURNING attempts <= ?", rs -> rs.next() && rs.getBoolean(1), key, Timestamp.from(now), Timestamp.from(start), Timestamp.from(start), Timestamp.from(now), max));
    }
}
