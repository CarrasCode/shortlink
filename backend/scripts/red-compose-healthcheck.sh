#!/usr/bin/env bash
set -euo pipefail

script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
backend_root=$(cd "$script_dir/.." && pwd)
repository_root=$(cd "$backend_root/.." && pwd)
cd "$backend_root"

compose=(docker compose --project-directory "$repository_root" -f "$repository_root/docker-compose.yml")

fail() {
  printf 'RED: %s\n' "$*" >&2
  exit 1
}

for tool in curl docker grep java mktemp python3 ss tail timeout; do
  command -v "$tool" >/dev/null 2>&1 || fail "required tool is unavailable: $tool"
done
timeout --signal=TERM --kill-after=2s 10s docker compose version >/dev/null 2>&1 || \
  fail 'Docker Compose v2 is unavailable or did not respond'
[[ -x ./mvnw ]] || fail 'Maven Wrapper is unavailable or not executable'
[[ -f pom.xml ]] || fail 'Maven configuration is unavailable'
[[ -f "$repository_root/docker-compose.yml" && -f "$repository_root/.env.example" ]] || \
  fail 'Repository Compose or environment example is unavailable'

java_bin=java
if [[ -n "${JAVA_HOME:-}" ]]; then
  java_bin="$JAVA_HOME/bin/java"
  [[ -x "$java_bin" ]] || fail "JAVA_HOME does not contain an executable Java: $java_bin"
fi
java_version=$("$java_bin" -version 2>&1 | grep -m1 'version' || true)
[[ "$java_version" =~ version\ \"21([.\"]|$) ]] || \
  fail "Java 21 is required (detected: ${java_version:-unknown})"

temp_dir=$(mktemp -d "${TMPDIR:-/tmp}/shortlink-compose-red.XXXXXX")
compose_project="shortlink-red-compose-${$}"
app_pid=''
postgres_port=''
server_port=''

stop_app() {
  [[ -n "$app_pid" ]] || return 0
  if kill -0 "$app_pid" >/dev/null 2>&1; then
    kill "$app_pid" >/dev/null 2>&1 || true
    for _ in {1..50}; do
      kill -0 "$app_pid" >/dev/null 2>&1 || break
      sleep 0.1
    done
    if kill -0 "$app_pid" >/dev/null 2>&1; then
      kill -KILL "$app_pid" >/dev/null 2>&1 || true
    fi
  fi
  wait "$app_pid" >/dev/null 2>&1 || true
  app_pid=''
}

cleanup() {
  set +e
  stop_app
  if [[ -n "$postgres_port" ]]; then
    POSTGRES_PORT="$postgres_port" timeout --signal=TERM --kill-after=5s 30s \
      "${compose[@]}" -p "$compose_project" down -v >/dev/null 2>&1
  fi
  rm -rf "$temp_dir"
}
trap cleanup EXIT

print_diagnostics() {
  local log_file=$1
  printf '%s\n' '--- bounded application diagnostics ---' >&2
  tail -n 80 "$log_file" >&2 || true
}

select_free_port() {
  local excluded=${1:-}
  local candidate
  for _ in {1..100}; do
    candidate=$((20000 + RANDOM % 30000))
    [[ "$candidate" != "$excluded" ]] || continue
    if [[ -z "$(ss -H -ltn "sport = :$candidate")" ]]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  return 1
}

postgres_port=$(select_free_port) || fail 'could not select a free PostgreSQL host port'
server_port=$(select_free_port "$postgres_port") || fail 'could not select a free application port'

rendered_compose="$temp_dir/compose.json"
compose_config_log="$temp_dir/compose-config.log"
POSTGRES_PORT="$postgres_port" timeout --signal=TERM --kill-after=5s 30s \
  "${compose[@]}" -p "$compose_project" config --format json >"$rendered_compose" 2>"$compose_config_log" || {
  tail -n 80 "$compose_config_log" >&2 || true
  fail 'Docker Compose configuration is invalid or timed out'
}
grep -Fqx '      test: ["CMD-SHELL", "pg_isready -U \"$${POSTGRES_USER}\" -d \"$${POSTGRES_DB}\""]' \
  "$repository_root/docker-compose.yml" || fail 'Compose source does not preserve escaped healthcheck variables exactly'

validate_healthcheck() {
  local config_file=$1
  local config_kind=$2
  python3 - "$config_file" "$config_kind" <<'PY'
import json
import sys

with open(sys.argv[1], encoding="utf-8") as stream:
    config = json.load(stream)
actual = config["services"]["postgres"]["healthcheck"]["test"] if sys.argv[2] == "compose" else config
expected = ["CMD-SHELL", 'pg_isready -U "${POSTGRES_USER}" -d "${POSTGRES_DB}"']
if not isinstance(actual, list) or len(actual) != 2 or not all(isinstance(value, str) for value in actual):
    raise SystemExit(f"invalid healthcheck structure: {actual!r}")
normalized = [actual[0], actual[1].replace("$$", "$")]
if normalized != expected:
    raise SystemExit(f"healthcheck mismatch: {actual!r}")
PY
}
validate_healthcheck "$rendered_compose" compose || fail 'rendered Compose healthcheck is not exact'

jar=target/shortlink-0.0.1-SNAPSHOT.jar
build_marker="$temp_dir/build-started"
: >"$build_marker"
rm -f "$jar"
build_log="$temp_dir/build.log"
if ! timeout --signal=TERM --kill-after=10s 8m ./mvnw -DskipTests package >"$build_log" 2>&1; then
  printf 'RED: positive JAR build preflight failed or timed out\n' >&2
  tail -n 80 "$build_log" >&2
  exit 1
fi
[[ -s "$jar" && "$jar" -nt "$build_marker" ]] || fail 'positive preflight did not produce a fresh executable JAR'

compose_up_log="$temp_dir/compose-up.log"
if ! POSTGRES_PORT="$postgres_port" timeout --signal=TERM --kill-after=10s 4m \
  "${compose[@]}" -p "$compose_project" up -d --wait postgres >"$compose_up_log" 2>&1; then
  tail -n 80 "$compose_up_log" >&2 || true
  fail 'PostgreSQL Compose startup/image operation failed or timed out'
fi

container_id=$(POSTGRES_PORT="$postgres_port" timeout --signal=TERM --kill-after=2s 10s \
  "${compose[@]}" -p "$compose_project" ps -q postgres) || fail 'could not resolve the PostgreSQL container'
[[ -n "$container_id" ]] || fail 'Docker Compose returned no PostgreSQL container'
container_healthcheck="$temp_dir/container-healthcheck.json"
timeout --signal=TERM --kill-after=2s 10s docker inspect \
  --format '{{json .Config.Healthcheck.Test}}' "$container_id" >"$container_healthcheck" || \
  fail 'could not inspect the PostgreSQL container healthcheck'
validate_healthcheck "$container_healthcheck" container || \
  fail 'container healthcheck is not the exact escaped CMD-SHELL command'

start_app() {
  local log_file=$1
  shift
  env SERVER_PORT="$server_port" "$@" "$java_bin" -jar "$jar" >"$log_file" 2>&1 &
  app_pid=$!
}

wait_for_positive_readiness() {
  local log_file=$1
  local deadline=$((SECONDS + 75))
  while ((SECONDS < deadline)); do
    if curl --silent --show-error --fail --max-time 2 \
      "http://127.0.0.1:${server_port}/actuator/health/readiness" >/dev/null 2>&1; then
      return 0
    fi
    if ! kill -0 "$app_pid" >/dev/null 2>&1; then
      set +e
      wait "$app_pid"
      local app_exit=$?
      set -e
      app_pid=''
      print_diagnostics "$log_file"
      fail "positive application baseline exited before readiness (exit $app_exit)"
    fi
    sleep 1
  done
  print_diagnostics "$log_file"
  fail 'positive application baseline timed out before readiness'
}

positive_log="$temp_dir/positive-readiness.log"
start_app "$positive_log" \
  DB_URL="jdbc:postgresql://127.0.0.1:${postgres_port}/shortlink" \
  DB_USERNAME=shortlink DB_PASSWORD=shortlink
wait_for_positive_readiness "$positive_log"
stop_app

run_startup_failure() {
  local name=$1
  local causal_pattern=$2
  shift 2
  local log_file="$temp_dir/${name}.log"
  local deadline=$((SECONDS + 60))
  local app_exit

  start_app "$log_file" "$@"
  while kill -0 "$app_pid" >/dev/null 2>&1; do
    if curl --silent --fail --max-time 2 \
      "http://127.0.0.1:${server_port}/actuator/health/readiness" >/dev/null 2>&1; then
      print_diagnostics "$log_file"
      stop_app
      fail "readiness unexpectedly succeeded for $name"
    fi
    if ((SECONDS >= deadline)); then
      print_diagnostics "$log_file"
      stop_app
      fail "$name timed out instead of failing causally"
    fi
    sleep 1
  done

  set +e
  wait "$app_pid"
  app_exit=$?
  set -e
  app_pid=''
  [[ "$app_exit" -ne 0 ]] || {
    print_diagnostics "$log_file"
    fail "$name unexpectedly exited successfully"
  }
  grep -Eqi "$causal_pattern" "$log_file" || {
    print_diagnostics "$log_file"
    fail "$name lacks scenario-specific causal evidence"
  }
  printf '%s failed causally with exit %s and never reported readiness.\n' "$name" "$app_exit"
}

run_startup_failure empty-config \
  'url.*(must start with|jdbc)|failed to determine a suitable driver|dataSource.*url|jdbcUrl.*required' \
  DB_URL= DB_USERNAME= DB_PASSWORD=
run_startup_failure invalid-config \
  'not-a-jdbc-url|url.*must start with.*jdbc|driver.*does not accept jdbcurl' \
  DB_URL=not-a-jdbc-url DB_USERNAME=shortlink DB_PASSWORD=shortlink
run_startup_failure unavailable-postgres \
  'connection refused|connect.*failed|could not open jdbc connection|unable to obtain connection' \
  DB_URL='jdbc:postgresql://127.0.0.1:1/shortlink' DB_USERNAME=shortlink DB_PASSWORD=shortlink

migration_dir="$temp_dir/migration"
mkdir "$migration_dir"
printf 'SELECT definitely_invalid;\n' >"$migration_dir/V2__forced_failure.sql"
run_startup_failure migration-failure \
  'migration.*failed|definitely_invalid|syntax error|does not exist' \
  DB_URL="jdbc:postgresql://127.0.0.1:${postgres_port}/shortlink" \
  DB_USERNAME=shortlink DB_PASSWORD=shortlink \
  SPRING_FLYWAY_LOCATIONS="filesystem:${migration_dir}"

printf 'Compose healthcheck, positive preflight, and four causal startup RED probes passed.\n'
