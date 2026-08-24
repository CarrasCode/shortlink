package com.shortlink.url.application;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.time.Instant;

public final class OwnerLinkCursorCodec {
    private static final byte VERSION = 1;
    private static final byte QUERY_VERSION = 2;
    private static final int FIXED_BODY_LENGTH = 50;
    private static final int SIGNATURE_LENGTH = 32;
    private static final int MAX_QUERY_BYTES = 800;
    private final byte[] secret;
    public OwnerLinkCursorCodec(String secret) { if (secret == null || secret.isBlank()) throw new IllegalArgumentException("cursor secret required"); this.secret = secret.getBytes(StandardCharsets.UTF_8); }
    public String encode(UUID owner, OwnerLinkFilter filter, int limit, Instant createdAt, UUID id) {
        return encode(owner, filter, limit, null, createdAt, id);
    }
    public String encode(UUID owner, OwnerLinkFilter filter, int limit, String query, Instant createdAt, UUID id) {
        byte[] queryBytes = query == null ? null : query.getBytes(StandardCharsets.UTF_8);
        if (queryBytes != null && (queryBytes.length == 0 || queryBytes.length > MAX_QUERY_BYTES)) throw new IllegalArgumentException("invalid cursor query");
        ByteBuffer buffer = ByteBuffer.allocate(FIXED_BODY_LENGTH + (queryBytes == null ? 0 : Integer.BYTES + queryBytes.length))
                .put(queryBytes == null ? VERSION : QUERY_VERSION)
                .putLong(owner.getMostSignificantBits()).putLong(owner.getLeastSignificantBits())
                .put((byte) filter.ordinal()).putInt(limit)
                .putLong(createdAt.getEpochSecond()).putInt(createdAt.getNano())
                .putLong(id.getMostSignificantBits()).putLong(id.getLeastSignificantBits());
        if (queryBytes != null) buffer.putInt(queryBytes.length).put(queryBytes);
        byte[] body = buffer.array();
        byte[] sig = sign(body); byte[] all = ByteBuffer.allocate(body.length + sig.length).put(body).put(sig).array();
        return Base64.getUrlEncoder().withoutPadding().encodeToString(all);
    }
    public Cursor decode(String token) {
        try { byte[] all = Base64.getUrlDecoder().decode(token); int n = all.length - SIGNATURE_LENGTH; if (n < FIXED_BODY_LENGTH) throw new IllegalArgumentException();
            byte[] body = java.util.Arrays.copyOf(all, n); if (!MessageDigest.isEqual(sign(body), java.util.Arrays.copyOfRange(all, n, all.length))) throw new IllegalArgumentException();
            ByteBuffer b = ByteBuffer.wrap(body); byte version = b.get();
            if (version == VERSION && n != FIXED_BODY_LENGTH) throw new IllegalArgumentException();
            if (version != VERSION && version != QUERY_VERSION) throw new IllegalArgumentException();
            UUID owner = new UUID(b.getLong(), b.getLong()); int f = b.get(); int limit = b.getInt(); Instant created = Instant.ofEpochSecond(b.getLong(), b.getInt()); UUID id = new UUID(b.getLong(), b.getLong());
            String query = null;
            if (version == QUERY_VERSION) { int length = b.getInt(); if (length < 1 || length > MAX_QUERY_BYTES || length != b.remaining()) throw new IllegalArgumentException(); byte[] queryBytes = new byte[length]; b.get(queryBytes); query = new String(queryBytes, StandardCharsets.UTF_8); }
            if (f < 0 || f >= OwnerLinkFilter.values().length || limit < 1 || limit > 100) throw new IllegalArgumentException(); return new Cursor(owner, OwnerLinkFilter.values()[f], limit, query, created, id);
        } catch (RuntimeException e) { throw new IllegalArgumentException("invalid cursor"); }
    }
    private byte[] sign(byte[] body) { try { Mac mac = Mac.getInstance("HmacSHA256"); mac.init(new SecretKeySpec(secret, "HmacSHA256")); return mac.doFinal(body); } catch (Exception e) { throw new IllegalStateException(e); } }
    public record Cursor(UUID owner, OwnerLinkFilter filter, int limit, String query, Instant createdAt, UUID id) { }
}
