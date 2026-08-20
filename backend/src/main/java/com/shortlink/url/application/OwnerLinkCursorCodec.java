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
    private static final byte VERSION = 1; private final byte[] secret;
    public OwnerLinkCursorCodec(String secret) { if (secret == null || secret.isBlank()) throw new IllegalArgumentException("cursor secret required"); this.secret = secret.getBytes(StandardCharsets.UTF_8); }
    public String encode(UUID owner, OwnerLinkFilter filter, int limit, Instant createdAt, UUID id) {
        byte[] body = ByteBuffer.allocate(1 + 16 + 1 + 4 + 8 + 4 + 16).put(VERSION).putLong(owner.getMostSignificantBits()).putLong(owner.getLeastSignificantBits()).put((byte) filter.ordinal()).putInt(limit).putLong(createdAt.getEpochSecond()).putInt(createdAt.getNano()).putLong(id.getMostSignificantBits()).putLong(id.getLeastSignificantBits()).array();
        byte[] sig = sign(body); byte[] all = ByteBuffer.allocate(body.length + sig.length).put(body).put(sig).array();
        return Base64.getUrlEncoder().withoutPadding().encodeToString(all);
    }
    public Cursor decode(String token) {
        try { byte[] all = Base64.getUrlDecoder().decode(token); int n = all.length - 32; if (n != 50 || all[0] != VERSION) throw new IllegalArgumentException();
            byte[] body = java.util.Arrays.copyOf(all, n); if (!MessageDigest.isEqual(sign(body), java.util.Arrays.copyOfRange(all, n, all.length))) throw new IllegalArgumentException();
            ByteBuffer b = ByteBuffer.wrap(body); b.get(); UUID owner = new UUID(b.getLong(), b.getLong()); int f = b.get(); int limit = b.getInt(); Instant created = Instant.ofEpochSecond(b.getLong(), b.getInt()); UUID id = new UUID(b.getLong(), b.getLong());
            if (f < 0 || f >= OwnerLinkFilter.values().length || limit < 1 || limit > 100) throw new IllegalArgumentException(); return new Cursor(owner, OwnerLinkFilter.values()[f], limit, created, id);
        } catch (RuntimeException e) { throw new IllegalArgumentException("invalid cursor"); }
    }
    private byte[] sign(byte[] body) { try { Mac mac = Mac.getInstance("HmacSHA256"); mac.init(new SecretKeySpec(secret, "HmacSHA256")); return mac.doFinal(body); } catch (Exception e) { throw new IllegalStateException(e); } }
    public record Cursor(UUID owner, OwnerLinkFilter filter, int limit, Instant createdAt, UUID id) { }
}
