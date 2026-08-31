ALTER TABLE short_links
    ALTER COLUMN expires_at DROP NOT NULL,
    DROP CONSTRAINT chk_short_links_expiry,
    ADD CONSTRAINT chk_short_links_expiry CHECK (
        expires_at IS NULL OR expires_at > created_at
    );
