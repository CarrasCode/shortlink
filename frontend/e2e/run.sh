#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
compose_file="$root/docker-compose.yml"
tmp_dir=""
compose_pid=""
cleanup_running=0
exit_status=""

cleanup() {
  local status="${exit_status:-$?}"
  (( cleanup_running )) && exit "$status"
  cleanup_running=1
  trap - EXIT INT TERM HUP
  if [[ -n "$compose_pid" ]] && kill -0 "$compose_pid" 2>/dev/null; then
    kill -TERM -- "-$compose_pid" 2>/dev/null || kill -TERM "$compose_pid" 2>/dev/null || true
    wait "$compose_pid" 2>/dev/null || true
  fi
  if command -v docker >/dev/null 2>&1 && [[ -n "${E2E_COMPOSE_PROJECT_NAME:-}" ]]; then
    docker compose --project-name "$E2E_COMPOSE_PROJECT_NAME" --file "$compose_file" \
      down --volumes --remove-orphans >/dev/null 2>&1 || true
  fi
  [[ -z "$tmp_dir" ]] || rm -rf -- "$tmp_dir"
  [[ -z "$tmp_dir" || ! -e "$tmp_dir" ]] || status=1
  exit "$status"
}
on_signal() {
  trap - INT TERM HUP
  if [[ -n "$compose_pid" ]] && kill -0 "$compose_pid" 2>/dev/null; then
    kill -TERM -- "-$compose_pid" 2>/dev/null || kill -TERM "$compose_pid" 2>/dev/null || true
    wait "$compose_pid" 2>/dev/null || true
  fi
  exit_status=143
  cleanup
}
trap cleanup EXIT
trap 'on_signal' INT TERM HUP

command -v docker >/dev/null || { echo "docker is required" >&2; exit 1; }
command -v node >/dev/null || { echo "node is required" >&2; exit 1; }
command -v npx >/dev/null || { echo "npx is required" >&2; exit 1; }
tmp_dir="$(mktemp -d "${TMPDIR:-/tmp}/shortlink-e2e.XXXXXX")"
chmod 700 "$tmp_dir"
export E2E_EMAIL_LOG_FILE="$tmp_dir/email.log"
touch "$E2E_EMAIL_LOG_FILE"
chmod 600 "$E2E_EMAIL_LOG_FILE"
eval "$(node "$root/frontend/e2e/support/provision-jwt.mjs")"
test -n "${IDENTITY_JWT_PRIVATE_KEY:-}" -a -n "${IDENTITY_JWT_PUBLIC_KEY:-}" -a "${IDENTITY_JWT_SECURE_COOKIES:-}" = false || { echo "invalid ephemeral JWT/cookie prerequisites" >&2; exit 1; }
export E2E_COMPOSE_PROJECT_NAME="${E2E_COMPOSE_PROJECT_NAME:-shortlink-e2e-$$-$RANDOM}"
free_port() { node -e "const net=require('node:net');const s=net.createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})"; }
export POSTGRES_PORT="${E2E_POSTGRES_PORT:-$(free_port)}"
export E2E_FRONTEND_PORT="${E2E_FRONTEND_PORT:-$(free_port)}"
export E2E_BACKEND_PORT="${E2E_BACKEND_PORT:-$(free_port)}"
export SHORTLINK_PUBLIC_ORIGIN="http://127.0.0.1:${E2E_FRONTEND_PORT}"
[ "$POSTGRES_PORT" != 45739 ] && [ "$E2E_FRONTEND_PORT" != 45739 ] && [ "$E2E_BACKEND_PORT" != 45739 ] || { echo "refusing protected port 45739" >&2; exit 1; }
export POSTGRES_DB="shortlink_e2e"
export POSTGRES_USER="shortlink_e2e"
export POSTGRES_PASSWORD="shortlink_e2e"
export DB_URL="jdbc:postgresql://127.0.0.1:${POSTGRES_PORT}/${POSTGRES_DB}"
export DB_USERNAME="$POSTGRES_USER"
export DB_PASSWORD="$POSTGRES_PASSWORD"
export SERVER_PORT="$E2E_BACKEND_PORT"

setsid docker compose --project-name "$E2E_COMPOSE_PROJECT_NAME" --file "$compose_file" \
  up --detach --wait postgres &
compose_pid=$!
wait "$compose_pid"
compose_pid=""
cd "$root/frontend"
npx --no-install playwright test "$@"
