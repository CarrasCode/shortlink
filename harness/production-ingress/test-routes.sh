#!/usr/bin/env bash
set -euo pipefail

ROOT="$(CDPATH='' cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
readonly ROOT
readonly FRAGMENT="$ROOT/deploy/production-ingress/curtu.link.caddy"
readonly SCHEMA="$ROOT/deploy/production-ingress/ingress.schema"

fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
has() { grep -Fq -- "$2" "$1" || fail "$2 missing from $1"; }

test -f "$FRAGMENT" || fail "missing ingress fragment"
test -f "$SCHEMA" || fail "missing ingress schema"
has "$FRAGMENT" 'https://curtu.link'
has "$FRAGMENT" 'http://curtu.link'
has "$FRAGMENT" 'www.curtu.link'
has "$FRAGMENT" 'redir https://curtu.link{uri} permanent'
has "$FRAGMENT" '@api path /api/*'
has "$FRAGMENT" '@redirect path /r/*'
has "$FRAGMENT" '@shortCode path_regexp shortCode ^/[A-Za-z0-9]{8}$'
has "$FRAGMENT" 'reverse_proxy backend:8080'
has "$FRAGMENT" 'reverse_proxy frontend:8080'
if grep -Eq 'shortlink-backend:8080|/srv/shortlink/frontend|try_files|file_server' "$FRAGMENT"; then
  fail 'fragment contains stale host-root or service topology'
fi
has "$FRAGMENT" 'respond 421'
has "$FRAGMENT" 'respond 404'
has "$SCHEMA" 'host: curtu.link'
has "$SCHEMA" 'tls: required'
has "$SCHEMA" 'alternate-host: deny'
has "$SCHEMA" 'direct-ip: deny'
has "$SCHEMA" 'backend: backend:8080'
has "$SCHEMA" 'frontend: frontend:8080'
if grep -Eq 'https?://\*|\*\.curtu\.link|tls internal' "$FRAGMENT"; then
  fail 'wildcard or local-only TLS contract found'
fi

printf 'PASS: ingress route contract (static)\n'
