package com.shortlink.url.infrastructure.persistence;

import com.shortlink.url.application.*;
import com.shortlink.reputation.application.ReputationOwnerProjection;
import com.shortlink.reputation.domain.ReputationStatus;
import com.shortlink.url.domain.ShortLinkStatus;
import java.sql.Timestamp; import java.time.Instant; import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate; import org.springframework.stereotype.Repository; import org.springframework.transaction.annotation.Transactional;
import com.shortlink.url.infrastructure.configuration.UrlProperties;

@Repository
public class JdbcOwnerLinkStore implements OwnerLinkStore {
    private final JdbcTemplate jdbc; private final OwnerLinkCursorCodec cursors; private final UrlProperties properties;
    public JdbcOwnerLinkStore(JdbcTemplate jdbc, OwnerLinkCursorCodec cursors, UrlProperties properties) { this.jdbc = jdbc; this.cursors = cursors; this.properties=properties; }
    @Override @Transactional(readOnly = true)
    public OwnerLinkPage list(UUID owner, OwnerLinkFilter filter, int limit, String query, OwnerLinkCursorCodec.Cursor after, Instant now) {
        String eligibility = filter == OwnerLinkFilter.ACTIVE ? "(expires_at IS NULL OR expires_at > ?) AND deleted_at IS NULL" : filter == OwnerLinkFilter.EXPIRED ? "expires_at IS NOT NULL AND expires_at <= ? AND deleted_at IS NULL" : "TRUE";
        String search = query == null ? "" : " AND (code ILIKE ? ESCAPE '\\' OR alias_display ILIKE ? ESCAPE '\\' OR destination ILIKE ? ESCAPE '\\')";
        String anchor = after == null ? "" : " AND (created_at,id) < (?,?)";
        String sql = "SELECT l.id,l.code,l.alias_display,l.destination,l.created_at,l.expires_at,l.deleted_at,l.restore_until,r.status,r.checked_at,r.verdict_expires_at "
                + "FROM short_links l LEFT JOIN url_reputation_reviews r ON r.link_id=l.id WHERE l.owner_id=? AND " + eligibility.replace("expires_at", "l.expires_at").replace("deleted_at", "l.deleted_at") + search.replace("code", "l.code").replace("alias_display", "l.alias_display").replace("destination", "l.destination") + anchor.replace("created_at", "l.created_at").replace("id", "l.id") + " ORDER BY l.created_at DESC,l.id DESC LIMIT ?";
        List<Object> args = new ArrayList<>(); args.add(owner); if (filter != OwnerLinkFilter.ALL) args.add(Timestamp.from(now)); if (query != null) { String pattern = "%" + escapeLike(query) + "%"; args.add(pattern); args.add(pattern); args.add(pattern); } if (after != null) { args.add(Timestamp.from(after.createdAt())); args.add(after.id()); } args.add(limit + 1);
        record Row(UUID id,String code,String alias,String destination,Instant created,Instant expiry,Instant deleted,Instant restore,ReputationOwnerProjection reputation) { }
        List<Row> rows = jdbc.query(sql, (rs,n) -> new Row((UUID)rs.getObject(1),rs.getString(2),rs.getString(3),rs.getString(4),rs.getTimestamp(5).toInstant(),instant(rs.getTimestamp(6)),instant(rs.getTimestamp(7)),instant(rs.getTimestamp(8)),rs.getString(9)==null?null:new ReputationOwnerProjection(ReputationStatus.valueOf(rs.getString(9)),instant(rs.getTimestamp(10)),instant(rs.getTimestamp(11)))), args.toArray());
        String next=null; if (rows.size()>limit) { Row last=rows.get(limit-1); rows=new ArrayList<>(rows.subList(0,limit)); next=cursors.encode(owner,filter,limit,query,last.created,last.id); }
        List<OwnerLinkView> views=rows.stream().map(r -> new OwnerLinkView(r.code,r.alias,properties.publicOrigin()+(r.alias==null?"/"+r.code:"/r/"+r.alias),r.destination,r.created,r.expiry,r.deleted==null?(r.expiry==null||r.expiry.isAfter(now)?ShortLinkStatus.ACTIVE:ShortLinkStatus.EXPIRED):ShortLinkStatus.DELETED,r.deleted,r.restore,
                r.reputation)).toList(); return new OwnerLinkPage(views,next);
    }
    @Override @Transactional public boolean delete(UUID owner, String code, Instant now) { return jdbc.update("UPDATE short_links AS s SET deleted_at=stamp.deleted_at,restore_until=stamp.deleted_at + interval '30 days' FROM (SELECT clock_timestamp() AS deleted_at) stamp WHERE s.owner_id=? AND s.code=? AND s.deleted_at IS NULL", owner, code) == 1 || jdbc.queryForObject("SELECT count(*) FROM short_links WHERE owner_id=? AND code=? AND deleted_at IS NOT NULL", Integer.class, owner, code) > 0; }
    @Override @Transactional public RestoreResult restore(UUID owner, String code, Instant now) { var row=jdbc.query("SELECT deleted_at,restore_until FROM short_links WHERE owner_id=? AND code=? FOR UPDATE", rs -> rs.next() ? new Object[]{rs.getTimestamp(1),rs.getTimestamp(2)} : null, owner, code); if (row == null) return RestoreResult.NOT_FOUND; if (row[0] == null) return RestoreResult.NOOP; if (!now.isBefore(((Timestamp)row[1]).toInstant())) return RestoreResult.EXPIRED; jdbc.update("UPDATE short_links SET deleted_at=NULL,restore_until=NULL WHERE owner_id=? AND code=? AND deleted_at IS NOT NULL", owner,code); return RestoreResult.RESTORED; }
    private static Instant instant(Timestamp value) { return value == null ? null : value.toInstant(); }
    private static String escapeLike(String query) { return query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_"); }
}
