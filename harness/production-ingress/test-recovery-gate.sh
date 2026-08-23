#!/usr/bin/env bash
set -euo pipefail

ROOT="$(CDPATH='' cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
readonly ROOT
readonly WORKFLOW="$ROOT/harness/production-ingress/recovery.workflow"
readonly RECEIPTS="$ROOT/harness/production-ingress/receipts.schema"
readonly GATE="$ROOT/deploy/production/backup-restore-gate.schema"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/shortlink-recovery.XXXXXX")"
readonly TMP
cleanup() { rm -rf -- "$TMP"; }
trap cleanup EXIT

fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
has() { grep -Fq -- "$2" "$1" || fail "$2 missing from $1"; }

for file in "$WORKFLOW" "$RECEIPTS" "$GATE"; do test -f "$file" || fail "missing $file"; done
for key in source backup upload integrity restore flyway sanitized; do has "$WORKFLOW" "$key: required"; done
has "$WORKFLOW" 'tool_image: postgres:16-alpine'
has "$WORKFLOW" 'uploader_image: amazon/aws-cli:2.27.43'
has "$WORKFLOW" 'restore_target: isolated-temporary-database'
has "$WORKFLOW" 'database_rollback: forbidden'
has "$WORKFLOW" 'activation_window: 30-minutes'
has "$WORKFLOW" 'preconditions: shortlink-and-infrastructure-validation-pass'
has "$WORKFLOW" 'reload: authorized-safe-caddy-reload-only'
has "$WORKFLOW" 'abort: validation-failure-or-timeout'
has "$WORKFLOW" 'rollback: retained-shortlink-and-infrastructure-revisions'
has "$WORKFLOW" 'unrelated_workloads: unchanged'
has "$RECEIPTS" 'secret_values: forbidden'
has "$RECEIPTS" 'status: pass|abort'
has "$GATE" 'rollback: application-only-no-database-rollback'

receipt="$TMP/receipt"
printf '%s\n' \
  'schema: production-receipt/v1' \
  'status: pass' \
  'source_revision: 0000000000000000000000000000000000000000' \
  'backup_object: redacted-object-id' \
  'backup_digest: sha256:redacted-digest' \
  'integrity: pass' \
  'restore: pass' \
  'flyway: pass' \
  'database_rollback: forbidden' \
  'secret_values: forbidden' > "$receipt"
while IFS=: read -r key value; do
  [[ "$key" =~ ^[a-z_]+$ ]] || fail 'receipt contains unsafe key'
  [[ -n "${value//[[:space:]]/}" ]] || fail "receipt value missing for $key"
done < "$receipt"
if grep -Eqi 'password|token|secret=.*[^f]+' "$receipt"; then fail 'receipt appears to contain secret material'; fi
printf 'PASS: backup and restore gate contract\n'
