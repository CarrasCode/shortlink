package com.shortlink.reputation.infrastructure.persistence;

import com.shortlink.reputation.application.*;
import com.shortlink.reputation.domain.ReputationStatus;
import java.sql.Timestamp;
import java.time.*;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
public class JdbcReviewJobStore implements ReviewJobStore {
    private final JdbcTemplate jdbc;
    public JdbcReviewJobStore(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Override @Transactional
    public Claim claimDue(Instant now, Duration lease) {
        var rows = jdbc.query("SELECT j.id,j.link_id,j.kind,j.generation,j.attempts,s.destination,j.created_at,r.status " +
                "FROM url_reputation_review_jobs j JOIN short_links s ON s.id=j.link_id JOIN url_reputation_reviews r ON r.link_id=j.link_id " +
                "WHERE j.status IN ('PENDING','RUNNING') AND j.attempts<5 AND j.created_at + INTERVAL '24 hours'>? " +
                "AND j.available_at<=? AND (j.lease_until IS NULL OR j.lease_until<=?) " +
                "ORDER BY j.available_at,j.created_at,j.id FOR UPDATE SKIP LOCKED LIMIT 1", (rs,n) -> new Object[]{
                rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getString(3), rs.getInt(4), rs.getInt(5),
                rs.getString(6), rs.getTimestamp(7).toInstant(), rs.getString(8)},
                Timestamp.from(now), Timestamp.from(now), Timestamp.from(now));
        if (rows.isEmpty()) return null;
        Object[] r = rows.get(0); UUID jobId=(UUID)r[0], linkId=(UUID)r[1], token=UUID.randomUUID(); int attempt=(int)r[4]+1;
        Instant deadline=((Instant)r[6]).plus(Duration.ofHours(24));
        jdbc.update("UPDATE url_reputation_review_jobs SET status='RUNNING',attempts=?,lease_token=?,lease_until=? WHERE id=?",
                attempt, token, Timestamp.from(now.plus(lease)), jobId);
        jdbc.update("INSERT INTO url_reputation_review_attempts(job_id,attempt_number,scheduled_at,started_at) VALUES(?,?,?,?)",
                jobId, attempt, Timestamp.from(now), Timestamp.from(now));
        return new Claim(jobId,linkId,token,(String)r[5],(String)r[2],(int)r[3],attempt,(Instant)r[6],deadline,(String)r[7]);
    }

    @Override @Transactional
    public boolean reserveQuota(YearMonth month) {
        return !jdbc.query("INSERT INTO url_reputation_monthly_quota(month_start,reserved_calls) VALUES (?,1) " +
                "ON CONFLICT(month_start) DO UPDATE SET reserved_calls=url_reputation_monthly_quota.reserved_calls+1 " +
                "WHERE url_reputation_monthly_quota.reserved_calls<90000 RETURNING month_start", (rs,n)->rs.getDate(1),
                java.sql.Date.valueOf(month.atDay(1))).isEmpty();
    }

    @Override @Transactional
    public void complete(Claim c, ReputationLookupResult result, Instant now) {
        String status=result.hasMatch()?"BLOCKED":("REVALIDATION".equals(c.kind()) && "BLOCKED".equals(c.currentStatus()) ? "BLOCKED" : "REVIEWED");
        String match=result.match()==null?null:result.match().name();
        int changed=jdbc.update("UPDATE url_reputation_review_jobs SET status='DONE',lease_token=NULL,lease_until=NULL WHERE id=? AND status='RUNNING' AND lease_token=?",c.jobId(),c.leaseToken());
        if(changed==1) {
            jdbc.update("UPDATE url_reputation_reviews SET status=?,latest_match=COALESCE(?,CASE WHEN ?='BLOCKED' THEN latest_match END),checked_at=?,verdict_expires_at=?,last_error_code=NULL,last_error_at=NULL WHERE link_id=? AND generation=?",
                    status,match,status,Timestamp.from(now),Timestamp.from(now.plus(Duration.ofHours(24))),c.linkId(),c.generation());
            jdbc.update("UPDATE url_reputation_review_attempts SET completed_at=?,outcome=? WHERE job_id=? AND attempt_number=?",Timestamp.from(now),status,c.jobId(),c.attempt());
        }
    }

    @Override @Transactional
    public void retry(Claim c, String error, Instant availableAt, boolean exhausted, Instant now) {
        String state=exhausted?"EXHAUSTED":"PENDING";
        int changed=jdbc.update("UPDATE url_reputation_review_jobs SET status=?,available_at=?,lease_token=NULL,lease_until=NULL,last_error_code=?,last_error_at=? WHERE id=? AND status='RUNNING' AND lease_token=?",
                state,Timestamp.from(availableAt),error,Timestamp.from(now),c.jobId(),c.leaseToken());
        if(changed==1) { jdbc.update("UPDATE url_reputation_reviews SET last_error_code=?,last_error_at=? WHERE link_id=? AND generation=?",error,Timestamp.from(now),c.linkId(),c.generation());
            jdbc.update("UPDATE url_reputation_review_attempts SET completed_at=?,outcome=?,error_code=? WHERE job_id=? AND attempt_number=?",Timestamp.from(now),error,error,c.jobId(),c.attempt()); }
    }

    @Override @Transactional
    public void purge(Instant cutoff) {
        jdbc.update("DELETE FROM url_reputation_review_attempts WHERE completed_at<?",Timestamp.from(cutoff));
        jdbc.update("UPDATE url_reputation_review_jobs SET last_error_code=NULL,last_error_at=NULL WHERE last_error_at<?",Timestamp.from(cutoff));
        jdbc.update("UPDATE url_reputation_reviews SET last_error_code=NULL,last_error_at=NULL WHERE last_error_at<?",Timestamp.from(cutoff));
    }

    @Override @Transactional
    public void scheduleBlockedRevalidations(Instant now) {
        var links = jdbc.query("SELECT link_id,generation FROM url_reputation_reviews r WHERE status='BLOCKED' AND verdict_expires_at<=? " +
                "AND NOT EXISTS (SELECT 1 FROM url_reputation_review_jobs j WHERE j.link_id=r.link_id AND j.kind='REVALIDATION' AND j.generation=r.generation AND j.status IN ('PENDING','RUNNING'))",
                (rs,n)->new Object[]{rs.getObject(1,UUID.class),rs.getInt(2)},Timestamp.from(now));
        for (Object[] link : links) {
            int generation=(int)link[1]+1;
            if (jdbc.update("UPDATE url_reputation_reviews SET generation=? WHERE link_id=? AND generation=? AND status='BLOCKED'",
                    generation,link[0],link[1])==1) {
                jdbc.update("INSERT INTO url_reputation_review_jobs(id,link_id,kind,generation,status,attempts,available_at) VALUES(?,?, 'REVALIDATION',?,'PENDING',0,?)",
                        UUID.randomUUID(),link[0],generation,Timestamp.from(now));
            }
        }
    }
}
