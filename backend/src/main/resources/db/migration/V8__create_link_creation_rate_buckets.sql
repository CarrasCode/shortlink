CREATE TABLE link_creation_rate_limit_buckets (
    subject_kind VARCHAR(32) NOT NULL,
    subject_key VARCHAR(255) NOT NULL,
    window_kind VARCHAR(16) NOT NULL,
    window_start TIMESTAMPTZ NOT NULL,
    consumed BIGINT NOT NULL DEFAULT 0,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT link_creation_rate_limit_buckets_pk
        PRIMARY KEY (subject_kind, subject_key, window_kind, window_start),
    CONSTRAINT link_creation_rate_limit_buckets_subject_kind_ck
        CHECK (subject_kind IN ('OWNER', 'EFFECTIVE_IP')),
    CONSTRAINT link_creation_rate_limit_buckets_subject_key_ck
        CHECK (length(subject_key) > 0),
    CONSTRAINT link_creation_rate_limit_buckets_window_kind_ck
        CHECK (window_kind IN ('MINUTE', 'DAY')),
    CONSTRAINT link_creation_rate_limit_buckets_consumed_ck
        CHECK (consumed >= 0)
);

CREATE INDEX link_creation_rate_limit_buckets_cleanup_idx
    ON link_creation_rate_limit_buckets (last_seen_at);
