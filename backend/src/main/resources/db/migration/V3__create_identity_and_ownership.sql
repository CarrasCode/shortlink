CREATE TABLE users (
    id UUID PRIMARY KEY, email VARCHAR(320) NOT NULL, password_hash VARCHAR(100) NOT NULL,
    verified_at TIMESTAMPTZ, auth_epoch BIGINT NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT uk_users_email UNIQUE (email)
);
CREATE TABLE auth_action_tokens (
    id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES users(id), purpose VARCHAR(16) NOT NULL,
    token_hash VARCHAR(64) NOT NULL UNIQUE, expires_at TIMESTAMPTZ NOT NULL,
    consumed_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT chk_auth_action_purpose CHECK (purpose IN ('VERIFY','RESET'))
);
CREATE INDEX ix_auth_action_user_purpose ON auth_action_tokens(user_id, purpose);
CREATE TABLE refresh_sessions (
    id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES users(id), family_id UUID NOT NULL,
    token_hash VARCHAR(64) NOT NULL UNIQUE, replacement_id UUID REFERENCES refresh_sessions(id),
    rotated_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL
);
CREATE TABLE auth_abuse_buckets (
    bucket_key VARCHAR(320) PRIMARY KEY, window_started TIMESTAMPTZ NOT NULL, attempts INTEGER NOT NULL
);
ALTER TABLE short_links ADD COLUMN owner_id UUID REFERENCES users(id);
CREATE INDEX ix_short_links_owner_id ON short_links(owner_id);
