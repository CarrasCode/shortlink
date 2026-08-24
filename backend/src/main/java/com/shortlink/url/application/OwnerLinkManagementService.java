package com.shortlink.url.application;

import java.time.Clock;
import java.util.Locale;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class OwnerLinkManagementService {
    static final int MAX_QUERY_LENGTH = 200;
    private final OwnerLinkStore store; private final OwnerLinkCursorCodec cursors; private final Clock clock;
    public OwnerLinkManagementService(OwnerLinkStore store, OwnerLinkCursorCodec cursors, Clock clock) { this.store = store; this.cursors = cursors; this.clock = clock; }
    public OwnerLinkPage list(UUID owner, String filter, Integer limit, String cursor, String query) {
        OwnerLinkFilter f; int l = limit == null ? 20 : limit;
        try { f = filter == null || filter.isBlank() ? OwnerLinkFilter.ACTIVE : OwnerLinkFilter.valueOf(filter.toUpperCase()); } catch (Exception e) { throw new InvalidOwnerLinkQueryException(); }
        String normalizedQuery = normalizeQuery(query);
        if (l < 1 || l > 100) throw new InvalidOwnerLinkQueryException(); OwnerLinkCursorCodec.Cursor after = null;
        if (cursor != null) { try { after = cursors.decode(cursor); } catch (IllegalArgumentException e) { throw new InvalidOwnerLinkCursorException(); } if (!owner.equals(after.owner()) || f != after.filter() || l != after.limit() || !Objects.equals(normalizedQuery, after.query())) throw new InvalidOwnerLinkCursorException(); }
        return store.list(owner, f, l, normalizedQuery, after, clock.instant());
    }
    public void delete(UUID owner, String code) { if (!store.delete(owner, code, clock.instant())) throw new OwnerLinkNotFoundException(); }
    public void restore(UUID owner, String code) { switch (store.restore(owner, code, clock.instant())) { case RESTORED, NOOP -> { } case EXPIRED -> throw new OwnerLinkRestoreExpiredException(); default -> throw new OwnerLinkNotFoundException(); } }

    private static String normalizeQuery(String query) {
        if (query == null || query.isBlank()) return null;
        String normalized = query.strip().toLowerCase(Locale.ROOT);
        if (normalized.length() > MAX_QUERY_LENGTH) throw new InvalidOwnerLinkQueryException();
        return normalized;
    }
}
