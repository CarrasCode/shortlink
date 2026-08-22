package com.shortlink.caller;

import java.util.Optional;
import java.util.UUID;

/** Neutral boundary exposing only the verified caller identity to application code. */
public interface CallerContext {
    Optional<UUID> callerId();

    default boolean verified() { return callerId().isPresent(); }
}
