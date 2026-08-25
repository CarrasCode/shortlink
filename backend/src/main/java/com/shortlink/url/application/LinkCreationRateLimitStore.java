package com.shortlink.url.application;

import java.time.Duration;
import java.util.List;

public interface LinkCreationRateLimitStore {
    LinkCreationRateLimitDecision consume(List<Bucket> buckets);
    int purge(Duration olderThan, int batchSize);

    record Bucket(String kind, String key, String window, int limit) {
        public Bucket {
            if (kind == null || key == null || window == null || limit <= 0) throw new IllegalArgumentException("invalid bucket");
        }
    }
}
