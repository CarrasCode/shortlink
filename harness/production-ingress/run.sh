#!/usr/bin/env bash
set -euo pipefail

ROOT="$(CDPATH='' cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
readonly ROOT
readonly FRAGMENT="$ROOT/deploy/production-ingress/curtu.link.caddy"

fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }

for script in test-routes.sh test-recovery-gate.sh; do
  bash "$ROOT/harness/production-ingress/$script"
done

if command -v caddy >/dev/null 2>&1; then
  caddy validate --config "$FRAGMENT" --adapter caddyfile
else
  printf 'SKIP: caddy unavailable; static ingress contracts passed\n'
fi

printf 'PASS: production ingress harness\n'
