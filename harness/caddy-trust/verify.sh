#!/usr/bin/env bash
set -euo pipefail

readonly SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
readonly REPOSITORY_ROOT="$(git -C "$SCRIPT_DIR" rev-parse --show-toplevel)"
readonly HARNESS_DIR="$REPOSITORY_ROOT/harness/caddy-trust"
readonly BACKEND_DIR="$REPOSITORY_ROOT/backend"
readonly COMPOSE_FILE="$HARNESS_DIR/compose.yml"
readonly PROJECT_NAME="${SHORTLINK_CADDY_TRUST_PROJECT:-shortlink-caddy-trust-local}"
JAVA_COMMAND=''
RUNTIME_DIR=''
COMPOSE_TOUCHED=false
readonly -a COMPOSE=(
  docker compose
  --file "$COMPOSE_FILE"
  --project-directory "$HARNESS_DIR"
  --project-name "$PROJECT_NAME"
)

cleanup() {
  local exit_code=$?
  trap - EXIT INT TERM HUP

  if (( exit_code != 0 )) && [[ "$COMPOSE_TOUCHED" == true ]]; then
    printf 'Harness verification failed. Relevant container state follows.\n' >&2
    "${COMPOSE[@]}" ps --all >&2 || true
    "${COMPOSE[@]}" logs --no-color --tail 80 proxy spring >&2 || true
  fi
  if [[ "$COMPOSE_TOUCHED" == true ]] && ! "${COMPOSE[@]}" down --volumes --remove-orphans; then
    printf 'Harness cleanup failed; run the manual recovery command from the README.\n' >&2
    if (( exit_code == 0 )); then
      exit_code=1
    fi
  fi
  if [[ -n "${RUNTIME_DIR:-}" ]]; then
    rm -rf -- "$RUNTIME_DIR"
  fi

  exit "$exit_code"
}

# Install cleanup handling before Compose can create any resource.
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

run_scenario() {
  local name=$1
  local caller=$2
  local target=$3
  local expected_body=$4
  shift 4
  local response
  if ! response="$(
    "${COMPOSE[@]}" exec -T "$caller" \
      curl --silent --show-error --connect-timeout 3 --max-time 5 \
      --output - --write-out $'\n%{http_code}' \
      "$@" "$target"
  )"; then
    printf 'FAIL: %s (request execution failed)\n' "$name" >&2
    return 1
  fi

  local status="${response##*$'\n'}"
  local body="${response%$'\n'*}"
  if [[ "$status" != "200" ]]; then
    printf 'FAIL: %s (expected HTTP 200, received %s)\n' "$name" "$status" >&2
    return 1
  fi
  if [[ "$body" != "$expected_body" ]]; then
    printf 'FAIL: %s (expected body %q, received %q)\n' \
      "$name" "$expected_body" "$body" >&2
    return 1
  fi
  printf 'PASS: %s\n' "$name"
}

if [[ -n "${JAVA_HOME:-}" ]]; then
  JAVA_COMMAND="$JAVA_HOME/bin/java"
  if [[ ! -x "$JAVA_COMMAND" ]]; then
    printf 'JAVA_HOME does not provide an executable Java at %s.\n' "$JAVA_COMMAND" >&2
    exit 1
  fi
else
  JAVA_COMMAND="$(command -v java || true)"
  if [[ -z "$JAVA_COMMAND" ]]; then
    printf 'Java 21 is required; set JAVA_HOME or provide java on PATH.\n' >&2
    exit 1
  fi
fi
java_version="$($JAVA_COMMAND -version 2>&1)"
if [[ ! "$java_version" =~ version\ \"21(\.|\") ]]; then
  printf 'Java 21 is required; %s reported:\n%s\n' "$JAVA_COMMAND" "$java_version" >&2
  exit 1
fi

RUNTIME_DIR="$(mktemp -d "${TMPDIR:-/tmp}/shortlink-caddy-trust.XXXXXX")"
export RUNTIME_DEPENDENCIES_DIR="$RUNTIME_DIR/dependencies"
mkdir -p -- "$RUNTIME_DEPENDENCIES_DIR"
printf 'Compiling main and test sources and preparing runtime dependencies without running tests.\n'
(
  cd "$BACKEND_DIR"
  ./mvnw test-compile \
    org.apache.maven.plugins:maven-dependency-plugin:3.8.1:copy-dependencies \
    -DincludeScope=runtime \
    "-DoutputDirectory=$RUNTIME_DEPENDENCIES_DIR"
)

printf 'Validating Compose configuration.\n'
"${COMPOSE[@]}" config --quiet

printf 'Validating proxy Caddyfile with the pinned Caddy image.\n'
COMPOSE_TOUCHED=true
"${COMPOSE[@]}" run --rm --no-deps proxy \
  caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile

printf 'Starting the isolated trust topology.\n'
"${COMPOSE[@]}" up --detach

printf 'Waiting for the Spring boundary through Caddy.\n'
ready=false
for attempt in {1..30}; do
  if "${COMPOSE[@]}" exec -T untrusted \
    curl --silent --show-error --fail --connect-timeout 1 --max-time 2 \
    --output /dev/null http://proxy:8080/boundary; then
    ready=true
    break
  fi
  sleep 1
done
if [[ "$ready" != true ]]; then
  printf 'Spring boundary did not become ready within 30 seconds.\n' >&2
  exit 1
fi

run_scenario \
  'trusted fallback ignores caller-provided internal header' \
  trusted http://proxy:8080/boundary \
  $'peer=10.254.253.2\nheader=10.254.254.10\nresolved=10.254.254.10' \
  --header 'X-ShortLink-Client-IP: malicious'

run_scenario \
  'trusted single client address' \
  trusted http://proxy:8080/boundary \
  $'peer=10.254.253.2\nheader=198.51.100.23\nresolved=198.51.100.23' \
  --header 'X-Forwarded-For: 198.51.100.23'

run_scenario \
  'trusted chain rejects spoofed left-most address' \
  trusted http://proxy:8080/boundary \
  $'peer=10.254.253.2\nheader=198.51.100.23\nresolved=198.51.100.23' \
  --header 'X-Forwarded-For: 203.0.113.66, 198.51.100.23'

run_scenario \
  'trusted known multi-hop chain' \
  trusted http://proxy:8080/boundary \
  $'peer=10.254.253.2\nheader=198.51.100.23\nresolved=198.51.100.23' \
  --header 'X-Forwarded-For: 203.0.113.66, 198.51.100.23, 10.254.254.11'

run_scenario \
  'untrusted direct source ignores forwarding and internal headers' \
  untrusted http://proxy:8080/boundary \
  $'peer=10.254.253.2\nheader=10.254.254.12\nresolved=10.254.254.12' \
  --header 'X-Forwarded-For: 198.51.100.23, 10.254.254.11' \
  --header 'X-ShortLink-Client-IP: malicious'

run_scenario \
  'partly malformed trusted chain uses the valid client address' \
  trusted http://proxy:8080/boundary \
  $'peer=10.254.253.2\nheader=198.51.100.23\nresolved=198.51.100.23' \
  --header 'X-Forwarded-For: garbage, 198.51.100.23, not-an-ip'

run_scenario \
  'entirely malformed trusted chain falls back to the peer' \
  trusted http://proxy:8080/boundary \
  $'peer=10.254.253.2\nheader=10.254.254.10\nresolved=10.254.254.10' \
  --header 'X-Forwarded-For: garbage, not-an-ip'

run_scenario \
  'direct backend bypass cannot use the trusted internal header' \
  direct-caller http://spring:8080/boundary \
  $'peer=10.254.253.4\nheader=203.0.113.66\nresolved=<absent>' \
  --header 'X-ShortLink-Client-IP: 203.0.113.66'

printf 'All Caddy-to-Spring trust scenarios passed.\n'
