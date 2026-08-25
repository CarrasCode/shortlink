package com.shortlink.reputation.application;

public interface ReputationProvider {
    ReputationLookupResult lookup(String destination);
}
