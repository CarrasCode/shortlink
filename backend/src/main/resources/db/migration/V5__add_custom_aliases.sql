ALTER TABLE short_links
    ADD COLUMN alias_display VARCHAR(32),
    ADD COLUMN alias_canonical VARCHAR(32) COLLATE "C",
    ADD CONSTRAINT chk_short_links_alias_pair CHECK (
        (alias_display IS NULL) = (alias_canonical IS NULL)
    ),
    ADD CONSTRAINT chk_short_links_alias_owner CHECK (
        alias_display IS NULL OR owner_id IS NOT NULL
    ),
    ADD CONSTRAINT chk_short_links_alias_display CHECK (
        alias_display IS NULL OR alias_display ~ '^[A-Za-z0-9](?:[A-Za-z0-9-]{1,30}[A-Za-z0-9])?$'
    ),
    ADD CONSTRAINT chk_short_links_alias_canonical CHECK (
        alias_canonical IS NULL OR (
            alias_canonical = lower(alias_display COLLATE "C")
            AND alias_canonical ~ '^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])?$'
        )
    );

CREATE TABLE short_link_identifier_reservations (
    canonical_form VARCHAR(32) COLLATE "C" PRIMARY KEY,
    kind VARCHAR(16) NOT NULL,
    short_link_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT chk_short_link_identifier_kind CHECK (kind IN ('GENERATED', 'ALIAS')),
    CONSTRAINT fk_short_link_identifier_link FOREIGN KEY (short_link_id)
        REFERENCES short_links(id) DEFERRABLE INITIALLY DEFERRED
);

CREATE INDEX ix_short_link_identifier_link
    ON short_link_identifier_reservations(short_link_id);
CREATE UNIQUE INDEX uk_short_link_alias_canonical
    ON short_links(alias_canonical) WHERE alias_canonical IS NOT NULL;

INSERT INTO short_link_identifier_reservations(canonical_form, kind, short_link_id, created_at)
SELECT canonical_form, 'GENERATED', id, created_at
FROM (
    SELECT DISTINCT ON (lower(code COLLATE "C"))
        lower(code COLLATE "C") AS canonical_form, id, created_at
    FROM short_links
    ORDER BY lower(code COLLATE "C"), created_at, id
) historical_codes;

CREATE FUNCTION reserve_short_link_identifiers() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.alias_canonical IS NOT NULL THEN
        IF NEW.alias_canonical = lower(NEW.code COLLATE "C") THEN
            RAISE EXCEPTION USING
                ERRCODE = '23505',
                MESSAGE = 'duplicate key value violates unique constraint "uk_short_link_generated_canonical"',
                CONSTRAINT = 'uk_short_link_generated_canonical';
        END IF;
        BEGIN
            INSERT INTO short_link_identifier_reservations(canonical_form, kind, short_link_id, created_at)
            VALUES (NEW.alias_canonical, 'ALIAS', NEW.id, NEW.created_at);
        EXCEPTION WHEN unique_violation THEN
            RAISE EXCEPTION USING
                ERRCODE = '23505',
                MESSAGE = 'duplicate key value violates unique constraint "uk_short_link_alias_canonical"',
                CONSTRAINT = 'uk_short_link_alias_canonical';
        END;
    END IF;

    BEGIN
        INSERT INTO short_link_identifier_reservations(canonical_form, kind, short_link_id, created_at)
        VALUES (lower(NEW.code COLLATE "C"), 'GENERATED', NEW.id, NEW.created_at);
    EXCEPTION WHEN unique_violation THEN
        RAISE EXCEPTION USING
            ERRCODE = '23505',
            MESSAGE = 'duplicate key value violates unique constraint "uk_short_link_generated_canonical"',
            CONSTRAINT = 'uk_short_link_generated_canonical';
    END;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_short_links_reserve_identifiers
AFTER INSERT ON short_links
FOR EACH ROW EXECUTE FUNCTION reserve_short_link_identifiers();

CREATE FUNCTION prevent_short_link_alias_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.alias_display IS DISTINCT FROM NEW.alias_display
            OR OLD.alias_canonical IS DISTINCT FROM NEW.alias_canonical THEN
        RAISE EXCEPTION 'short link aliases are immutable' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_short_links_alias_immutable
BEFORE UPDATE OF alias_display, alias_canonical ON short_links
FOR EACH ROW EXECUTE FUNCTION prevent_short_link_alias_change();
