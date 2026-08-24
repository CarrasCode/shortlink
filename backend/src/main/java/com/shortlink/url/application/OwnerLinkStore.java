package com.shortlink.url.application;
import java.time.Instant;
import java.util.UUID;
public interface OwnerLinkStore {
    OwnerLinkPage list(UUID owner, OwnerLinkFilter filter, int limit, String query,
                       OwnerLinkCursorCodec.Cursor after, Instant now);
    boolean delete(UUID owner, String code, Instant now);
    RestoreResult restore(UUID owner, String code, Instant now);
    enum RestoreResult { RESTORED, NOOP, NOT_FOUND, EXPIRED }
}
