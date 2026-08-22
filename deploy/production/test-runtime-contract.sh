#!/usr/bin/env bash
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
compose="$root/deploy/production/compose.yaml"

fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
has() { grep -Fq -- "$2" "$1" || fail "$2 missing from $1"; }
env_file=''
negative=''
cleanup() { rm -f "$env_file" "$negative" /tmp/shortlink-secret-check.out; }
trap cleanup EXIT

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
has "$root/deploy/production/release-manifest.schema" 'revision: required-full-sha'
has "$root/deploy/production/backup-restore-gate.schema" 'restore: required-before-activation'
has "$root/deploy/production/validate-secrets.sh" '0400'

negative=$(mktemp)
trap 'rm -f "$negative"' EXIT
printf 'DB_URL=jdbc:postgresql://postgres:5432/shortlink\nDB_USERNAME=placeholder\nDB_PASSWORD=placeholder\nPOSTGRES_DB=shortlink\nPOSTGRES_USER=placeholder\nPOSTGRES_PASSWORD=placeholder\n' > "$negative"
chmod 0400 "$negative"
if bash "$root/deploy/production/validate-secrets.sh" "$negative" >/tmp/shortlink-secret-check.out 2>&1; then
  fail 'incomplete secret fixture was accepted'
fi
if grep -Eq 'placeholder|DB_PASSWORD=' /tmp/shortlink-secret-check.out; then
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
