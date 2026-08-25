#!/usr/bin/env bash
set -euo pipefail
file=${1:-/srv/shortlink/secrets/production.env}
test -f "$file" || { printf 'secret file is missing\n' >&2; exit 1; }
test "$(stat -c '%a' "$file")" = 400 || { printf 'secret file must be mode 0400\n' >&2; exit 1; }
test "$(stat -c '%u' "$file")" = "$(id -u)" || { printf 'secret file owner mismatch\n' >&2; exit 1; }
required=(DB_URL DB_USERNAME DB_PASSWORD POSTGRES_DB POSTGRES_USER POSTGRES_PASSWORD SHORTLINK_CURSOR_SECRET SHORTLINK_LINK_CREATION_RATE_LIMIT_IP_HMAC_SECRET IDENTITY_JWT_PRIVATE_KEY IDENTITY_JWT_PUBLIC_KEY SHORTLINK_PUBLIC_ORIGIN)
for key in "${required[@]}"; do
  value=$(awk -F= -v key="$key" '$1 == key { print substr($0, index($0, "=") + 1); exit }' "$file")
  test -n "$value" || { printf 'required secret is missing: %s\n' "$key" >&2; exit 1; }
  if test "$key" = SHORTLINK_LINK_CREATION_RATE_LIMIT_IP_HMAC_SECRET && test "$(LC_ALL=C printf '%s' "$value" | wc -c)" -lt 32; then
    printf 'required secret is too short: %s\n' "$key" >&2
    exit 1
  fi
done
printf 'secret contract valid for %s\n' "$file"
