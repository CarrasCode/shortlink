CREATE TABLE url_reputation_reviews (
    link_id UUID PRIMARY KEY REFERENCES short_links(id),
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    latest_match VARCHAR(32),
    generation INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    checked_at TIMESTAMPTZ,
    verdict_expires_at TIMESTAMPTZ,
    last_error_code VARCHAR(64),
    last_error_at TIMESTAMPTZ,
    CONSTRAINT url_reputation_reviews_status_ck CHECK (status IN ('PENDING', 'REVIEWED', 'BLOCKED')),
    CONSTRAINT url_reputation_reviews_match_ck CHECK (latest_match IS NULL OR latest_match IN
        ('MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE')),
    CONSTRAINT url_reputation_reviews_generation_ck CHECK (generation > 0),
    CONSTRAINT url_reputation_reviews_error_ck CHECK ((last_error_code IS NULL) = (last_error_at IS NULL))
);

CREATE TABLE url_reputation_review_jobs (
    id UUID PRIMARY KEY,
    link_id UUID NOT NULL REFERENCES short_links(id),
    kind VARCHAR(16) NOT NULL,
    generation INTEGER NOT NULL,
    status VARCHAR(16) NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    available_at TIMESTAMPTZ NOT NULL,
    lease_token UUID,
    lease_until TIMESTAMPTZ,
    last_error_code VARCHAR(64),
    last_error_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (link_id, kind, generation),
    CONSTRAINT url_reputation_review_jobs_attempts_ck CHECK (attempts >= 0)
);

CREATE TABLE url_reputation_review_attempts (
    id BIGSERIAL PRIMARY KEY,
    job_id UUID NOT NULL REFERENCES url_reputation_review_jobs(id),
    attempt_number INTEGER NOT NULL,
    scheduled_at TIMESTAMPTZ NOT NULL,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    outcome VARCHAR(32),
    error_code VARCHAR(64),
    UNIQUE (job_id, attempt_number)
);

CREATE TABLE url_reputation_review_audit (
    id BIGSERIAL PRIMARY KEY,
    link_id UUID NOT NULL REFERENCES short_links(id),
    generation INTEGER NOT NULL,
    actor VARCHAR(128) NOT NULL,
    reason VARCHAR(500) NOT NULL,
    action VARCHAR(32) NOT NULL,
    previous_status VARCHAR(16),
    new_status VARCHAR(16),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX url_reputation_review_attempts_cleanup_idx
    ON url_reputation_review_attempts (completed_at);
CREATE INDEX url_reputation_review_jobs_due_idx
    ON url_reputation_review_jobs (status, available_at);
