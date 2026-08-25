package com.shortlink.reputation.application;

import com.shortlink.reputation.domain.ReputationMatch;

public record ReputationLookupResult(ReputationMatch match) {
    public boolean hasMatch() {
        return match != null;
    }
}
