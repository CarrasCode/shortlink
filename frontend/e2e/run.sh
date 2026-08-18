#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
compose_file="$root/docker-compose.yml"
export E2E_COMPOSE_PROJECT_NAME="${E2E_COMPOSE_PROJECT_NAME:-shortlink-e2e-$$-$RANDOM}"
export POSTGRES_PORT="${E2E_POSTGRES_PORT:-55432}"
export E2E_FRONTEND_PORT="${E2E_FRONTEND_PORT:-44200}"
export E2E_BACKEND_PORT="${E2E_BACKEND_PORT:-48080}"
export POSTGRES_DB="shortlink_e2e"
export POSTGRES_USER="shortlink_e2e"
export POSTGRES_PASSWORD="shortlink_e2e"
export DB_URL="jdbc:postgresql://127.0.0.1:${POSTGRES_PORT}/${POSTGRES_DB}"
export DB_USERNAME="$POSTGRES_USER"
export DB_PASSWORD="$POSTGRES_PASSWORD"
export SERVER_PORT="$E2E_BACKEND_PORT"

cleanup() {
  status=$?
  trap - EXIT
  docker compose --project-name "$E2E_COMPOSE_PROJECT_NAME" --file "$compose_file" \
    down --volumes --remove-orphans >/dev/null 2>&1 || true
  exit "$status"
}
trap cleanup EXIT

docker compose --project-name "$E2E_COMPOSE_PROJECT_NAME" --file "$compose_file" \
  up --detach --wait postgres
npx --no-install playwright test "$@"
