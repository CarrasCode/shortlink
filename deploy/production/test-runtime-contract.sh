#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
compose="$root/deploy/production/compose.yaml"

fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
has() { grep -Fq -- "$2" "$1" || fail "$2 missing from $1"; }
env_file=''
missing_hmac=''
short_hmac=''
valid_hmac=''
cleanup() { rm -f "$env_file" "$missing_hmac" "$short_hmac" "$valid_hmac" /tmp/shortlink-secret-check.out; }
trap cleanup EXIT

write_secret_fixture() {
  local file=$1
  {
    printf 'DB_URL=jdbc:postgresql://postgres:5432/shortlink\nDB_USERNAME=placeholder\nDB_PASSWORD=placeholder\n'
    printf 'POSTGRES_DB=shortlink\nPOSTGRES_USER=placeholder\nPOSTGRES_PASSWORD=placeholder\n'
    printf 'SHORTLINK_CURSOR_SECRET=placeholder\nIDENTITY_JWT_PRIVATE_KEY=placeholder\nIDENTITY_JWT_PUBLIC_KEY=placeholder\n'
    printf 'SHORTLINK_PUBLIC_ORIGIN=https://shortlink.example\n'
    if test "$#" -eq 2; then
      printf 'SHORTLINK_LINK_CREATION_RATE_LIMIT_IP_HMAC_SECRET=%s\n' "$2"
    fi
  } > "$file"
  chmod 0400 "$file"
}

for file in frontend/Dockerfile frontend/.dockerignore backend/Dockerfile backend/.dockerignore \
  deploy/production/compose.yaml deploy/production/secrets.schema \
  deploy/production/release-manifest.schema deploy/production/backup-restore-gate.schema \
  deploy/production/validate-secrets.sh; do
  test -f "$root/$file" || fail "missing $file"
done

has "$root/frontend/Dockerfile" 'FROM node:22-alpine AS build'
has "$root/frontend/Dockerfile" 'nginx-unprivileged'
has "$root/backend/Dockerfile" 'eclipse-temurin:21-jdk'
has "$root/backend/Dockerfile" 'org.opencontainers.image.revision'
has "$compose" 'context: ../../frontend'
has "$compose" 'context: ../../backend'
has "$compose" 'dockerfile: Dockerfile'
has "$compose" 'SHORTLINK_FRONTEND_IMAGE'
has "$compose" 'SHORTLINK_BACKEND_IMAGE'
has "$root/backend/.dockerignore" 'secrets'
has "$root/frontend/.dockerignore" '.env'
has "$compose" 'internal: true'
has "$compose" 'external: true'
has "$compose" '/srv/shortlink/secrets/production.env'
has "$compose" 'unless-stopped'
has "$compose" 'cpus: "1.0"'
has "$compose" 'mem_limit: 768m'
has "$compose" 'healthcheck:'
has "$compose" 'expose: ["5432"]'
has "$compose" 'secrets-gate:'
has "$compose" 'SHORTLINK_SECRET_UID'
has "$compose" 'service_completed_successfully'
if grep -Eq '^\s+- "?[0-9]+:|published:' "$compose"; then fail 'application or database host port published'; fi
if grep -Eq 'POSTGRES_PASSWORD:|DB_PASSWORD:' "$compose"; then fail 'secret value in Compose'; fi

has "$root/deploy/production/secrets.schema" 'DB_PASSWORD'
has "$root/deploy/production/secrets.schema" 'SHORTLINK_LINK_CREATION_RATE_LIMIT_IP_HMAC_SECRET=required-minimum-32-utf8-bytes'
has "$root/deploy/production/release-manifest.schema" 'images: required-content-addressed-ids'
has "$root/deploy/production/release-manifest.schema" 'state: one-authoritative-file-binding-current-and-previous-manifests'
has "$root/deploy/production/release-manifest.schema" 'failure-before-activation-or-state-rename: retain-current-known-good-release'
has "$root/deploy/production/release-manifest.schema" 'failure-after-state-rename-directory-fsync: fail-target-remains-running-durability-uncertain-operator-reconciliation-required'
has "$root/deploy/production/README.md" 'Do not rerun deploy or rollback'
has "$root/deploy/production/README.md" 'No automatic reconciliation command exists.'
has "$root/deploy/production/backup-restore-gate.schema" 'off-server: deferred-required-before-disaster-recovery-claim'
has "$root/deploy/production/backup-restore-gate.schema" 'restore: required-isolated-database-before-activation'
has "$root/deploy/production/validate-secrets.sh" '0400'

missing_hmac=$(mktemp)
short_hmac=$(mktemp)
valid_hmac=$(mktemp)
short_value=$(printf 'x%.0s' {1..31})
valid_value=$(printf 'y%.0s' {1..32})
write_secret_fixture "$missing_hmac"
write_secret_fixture "$short_hmac" "$short_value"
write_secret_fixture "$valid_hmac" "$valid_value"

if bash "$root/deploy/production/validate-secrets.sh" "$missing_hmac" >/tmp/shortlink-secret-check.out 2>&1; then
  fail 'missing HMAC secret was accepted'
fi
if bash "$root/deploy/production/validate-secrets.sh" "$short_hmac" >/tmp/shortlink-secret-check.out 2>&1; then
  fail 'short HMAC secret was accepted'
fi
if grep -Eq 'placeholder|DB_PASSWORD=' /tmp/shortlink-secret-check.out || grep -Fq "$short_value" /tmp/shortlink-secret-check.out; then
  fail 'secret validator exposed a value'
fi
if ! bash "$root/deploy/production/validate-secrets.sh" "$valid_hmac" >/tmp/shortlink-secret-check.out 2>&1; then
  fail 'valid HMAC secret was rejected'
fi
if grep -Eq 'placeholder|DB_PASSWORD=' /tmp/shortlink-secret-check.out || grep -Fq "$valid_value" /tmp/shortlink-secret-check.out; then
  fail 'secret validator exposed a value'
fi

if command -v docker >/dev/null 2>&1; then
  env_file=$(mktemp)
  printf 'DB_URL=jdbc:postgresql://postgres:5432/shortlink\nDB_USERNAME=test\nDB_PASSWORD=test\nPOSTGRES_DB=shortlink\nPOSTGRES_USER=test\nPOSTGRES_PASSWORD=test\n' > "$env_file"
  SHORTLINK_ENV_FILE="$env_file" SHORTLINK_SECRET_UID="$(id -u)" VCS_REF=0000000000000000000000000000000000000000 BUILD_TOOL_VERSION=test \
    docker compose -f "$compose" config --quiet
else
  printf 'SKIP: docker unavailable; static runtime assertions passed\n'
fi
printf 'PASS: production runtime contract\n'
