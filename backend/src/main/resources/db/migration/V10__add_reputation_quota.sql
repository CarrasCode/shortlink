CREATE TABLE url_reputation_monthly_quota (
    month_start DATE PRIMARY KEY,
    reserved_calls INTEGER NOT NULL DEFAULT 0 CHECK (reserved_calls BETWEEN 0 AND 90000)
);
