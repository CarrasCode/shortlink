#!/usr/bin/env bash
set -euo pipefail

ROOT="$(CDPATH='' cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
readonly ROOT
readonly WORKFLOW="$ROOT/harness/production-ingress/recovery.workflow"
readonly RECEIPTS="$ROOT/harness/production-ingress/receipts.schema"
readonly GATE="$ROOT/deploy/production/backup-restore-gate.schema"
readonly VALIDATOR="$ROOT/harness/production-ingress/validate-receipt.sh"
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
has "$WORKFLOW" 'flyway_tool_image: flyway/flyway:13.3.0@sha256:eaaaef9e81578af3226576a6ff2b8ae949588e0ba298e9cc2e1b8c2fdb14b85a'
has "$WORKFLOW" 'flyway_target: isolated-restore-database'
has "$WORKFLOW" 'flyway_validate_command: flyway validate'
has "$WORKFLOW" 'flyway_migrate_command: flyway migrate'
grep -Fqx -- 'flyway_tool_image: flyway/flyway:13.3.0@sha256:eaaaef9e81578af3226576a6ff2b8ae949588e0ba298e9cc2e1b8c2fdb14b85a' "$WORKFLOW" || fail 'Flyway tool is not pinned to the approved OSS image digest'
grep -Eq '^flyway_(validate|migrate)_command: .*--database=isolated-restore-database$' "$WORKFLOW" || fail 'Flyway gate does not target isolated restore'
has "$RECEIPTS" 'secret_values: forbidden'
has "$RECEIPTS" 'status: pass|abort'
has "$GATE" 'rollback: application-only-no-database-rollback'

receipt="$TMP/receipt"
printf '%s\n' \
  'schema: production-receipt/v1' \
  'status: pass' \
  'source_revision: 0123456789abcdef0123456789abcdef01234567' \
  'infrastructure_revision: fedcba9876543210fedcba9876543210fedcba98' \
  'ingress_validation: pass' \
  'backup_digest: sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef' \
  'integrity: pass' \
  'restore: pass' \
  'flyway: pass' \
  'database_rollback: forbidden' \
  'secret_values: forbidden' \
  'caddy_reload: authorized-only' \
  'private_endpoints: forbidden' \
  'unrelated_workloads: unchanged' > "$receipt"
bash "$VALIDATOR" "$receipt" || fail 'complete receipt rejected'
expect_reject() {
  if bash "$VALIDATOR" "$1" >/dev/null 2>&1; then
    fail "accepted $1"
  else
    :
  fi
}
for bad in missing malformed unknown duplicate empty forbidden credential endpoint; do
  cp "$receipt" "$TMP/$bad"
  case $bad in
    missing) sed -i '/restore:/d' "$TMP/$bad" ;;
    malformed) sed -i 's/source_revision:.*/source_revision: nope/' "$TMP/$bad" ;;
    unknown) printf 'extra: value\n' >> "$TMP/$bad" ;;
    duplicate) printf 'status: pass\n' >> "$TMP/$bad" ;;
    empty) printf 'integrity: \n' >> "$TMP/$bad" ;;
    forbidden) sed -i 's/status: pass/status: done/' "$TMP/$bad" ;;
    credential) printf 'credential: hidden\n' >> "$TMP/$bad" ;;
    endpoint) sed -i 's/private_endpoints: forbidden/private_endpoints: https:\/\/internal.example/' "$TMP/$bad" ;;
  esac
  expect_reject "$TMP/$bad"
done
printf 'PASS: backup and restore gate contract\n'
