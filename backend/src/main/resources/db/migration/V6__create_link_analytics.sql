CREATE TABLE link_analytics_lifetime (
    link_id UUID PRIMARY KEY REFERENCES short_links(id),
    total_count BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT chk_link_analytics_lifetime_total CHECK (total_count >= 0)
);

CREATE TABLE link_analytics_daily (
    link_id UUID NOT NULL REFERENCES short_links(id),
    observed_on DATE NOT NULL,
    country_code CHAR(2) NOT NULL,
    bot_label VARCHAR(32) NOT NULL,
    total_count BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (link_id, observed_on, country_code, bot_label),
    CONSTRAINT chk_link_analytics_daily_total CHECK (total_count >= 0),
    CONSTRAINT chk_link_analytics_country CHECK (country_code ~ '^[A-Z]{2}$'),
    CONSTRAINT chk_link_analytics_bot CHECK (bot_label IN ('BOT_IDENTIFIED', 'NOT_IDENTIFIED_AS_BOT'))
);

CREATE INDEX ix_link_analytics_daily_retention ON link_analytics_daily(observed_on);
