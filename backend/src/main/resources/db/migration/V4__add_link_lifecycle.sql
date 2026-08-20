ALTER TABLE short_links
    ADD COLUMN deleted_at TIMESTAMPTZ,
    ADD COLUMN restore_until TIMESTAMPTZ,
    ADD CONSTRAINT chk_short_links_lifecycle_pair CHECK (
        (deleted_at IS NULL) = (restore_until IS NULL)
        AND (deleted_at IS NULL OR restore_until = deleted_at + interval '30 days')
    ),
    ADD CONSTRAINT chk_short_links_deleted_after_created CHECK (
        deleted_at IS NULL OR deleted_at >= created_at
    );

CREATE INDEX ix_short_links_owner_created_id
    ON short_links (owner_id, created_at DESC, id DESC);
CREATE INDEX ix_short_links_owner_active_created_id
    ON short_links (owner_id, created_at DESC, id DESC)
    WHERE deleted_at IS NULL;

CREATE FUNCTION enforce_restore_window() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.restore_until < clock_timestamp() THEN
        RAISE EXCEPTION 'short link restore window has expired';
    END IF;
    RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER trg_short_links_restore_window
AFTER UPDATE OF deleted_at, restore_until ON short_links
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
WHEN (OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL)
EXECUTE FUNCTION enforce_restore_window();
