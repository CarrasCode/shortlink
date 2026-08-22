package com.shortlink.analytics;

import java.util.Optional;
import java.util.UUID;

public interface AnalyticsOwnerLinkReader {
    Optional<UUID> find(UUID verifiedOwner, String code);
}
