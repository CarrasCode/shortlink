CREATE TABLE short_links (
    id UUID PRIMARY KEY,
    code VARCHAR(8) NOT NULL,
    destination TEXT NOT NULL,
    status VARCHAR(16) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT uk_short_links_code UNIQUE (code),
    CONSTRAINT chk_short_links_code_length CHECK (char_length(code) = 8),
    CONSTRAINT chk_short_links_status CHECK (status IN ('ACTIVE')),
    CONSTRAINT chk_short_links_expiry CHECK (expires_at > created_at)
);
