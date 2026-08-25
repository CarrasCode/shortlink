package com.shortlink.reputation.application;

import java.util.UUID;

public interface ReviewJobEnqueuer {
    void enqueueInitial(UUID linkId, String destination);
}
