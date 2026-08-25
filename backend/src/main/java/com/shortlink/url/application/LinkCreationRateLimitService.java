package com.shortlink.url.application;

import com.shortlink.url.infrastructure.configuration.LinkCreationRateLimitProperties;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.scheduling.annotation.Scheduled;

@Service
public class LinkCreationRateLimitService {
    private final LinkCreationRateLimitStore store;
    private final LinkCreationRateLimitProperties properties;

    public LinkCreationRateLimitService(LinkCreationRateLimitStore store, LinkCreationRateLimitProperties properties) {
        this.store = store; this.properties = properties;
    }

    public void enforce(UUID ownerId, String effectiveIp) {
        LinkCreationRateLimitDecision decision = consume(ownerId, effectiveIp);
        if (!decision.allowed()) throw new LinkCreationRateLimitedException(decision.retryAfterSeconds());
    }

    public LinkCreationRateLimitDecision consume(UUID ownerId, String effectiveIp) {
        try {
            String ip = hmac(effectiveIp);
            new LinkCreationRateLimitSubject(ownerId, ip);
            List<LinkCreationRateLimitStore.Bucket> buckets = new ArrayList<>();
            if (ownerId == null) add(buckets, "EFFECTIVE_IP", ip, properties.anonymous());
            else {
                add(buckets, "OWNER", ownerId.toString(), properties.owner());
                add(buckets, "EFFECTIVE_IP", ip, properties.ownerIp());
            }
            return store.consume(buckets);
        } catch (DataAccessException | IllegalStateException failure) {
            throw new LinkCreationRateLimitUnavailableException(failure);
        }
    }

    public int cleanup() {
        return store.purge(properties.cleanupAge(), properties.cleanupBatchSize());
    }

    @Scheduled(fixedDelay = 3_600_000L)
    public void scheduledCleanup() {
        cleanup();
    }

    private static void add(List<LinkCreationRateLimitStore.Bucket> buckets, String kind, String key,
                            LinkCreationRateLimitProperties.Limits limits) {
        buckets.add(new LinkCreationRateLimitStore.Bucket(kind, key, "MINUTE", limits.perMinute()));
        buckets.add(new LinkCreationRateLimitStore.Bucket(kind, key, "DAY", limits.perDay()));
    }

    private String hmac(String value) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException("effective IP is required");
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(properties.ipHmacSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return "v1:" + HexFormat.of().formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception failure) { throw new IllegalStateException("cannot create IP identity", failure); }
    }
}
