#!/usr/bin/env bash
set -euo pipefail

repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
remote="$repo/deploy/production/remote-deployment.sh"
deploy="$repo/deploy/production/deploy.sh"
support="$repo/deploy/production/test-support"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
assert_contains() { grep -Fq -- "$2" "$1" || fail "missing expected text: $2"; }
assert_not_contains() { if grep -Fq -- "$2" "$1"; then fail "unexpected text: $2"; fi; }
assert_fails() { local message=$1; shift; if "$@" >"$tmp/out" 2>&1; then fail "$message"; fi; }
state_current() { awk -F= '$1 == "current" { print $2 }' "$1/deployment-state"; }
state_previous() { awk -F= '$1 == "previous" { print $2 }' "$1/deployment-state"; }
release_frontend_id() { awk -F= '$1 == "frontend_id" { print $2 }' "$1/releases/$2/manifest"; }
running_frontend_id() { printf '%s\n' "$(< "$1/fake/running-frontend")"; }

make_source() {
  local source=$1 marker=$2
  mkdir -p "$source/deploy/production"
  cp "$repo/deploy/production/compose.yaml" "$source/deploy/production/compose.yaml"
  printf '#!/usr/bin/env bash\nset -euo pipefail\ntest -f "$1"\n' > "$source/deploy/production/validate-secrets.sh"
  chmod 0755 "$source/deploy/production/validate-secrets.sh"
  printf '%s\n' "$marker" > "$source/release-marker"
  git -C "$source" init -q
  git -C "$source" add .
  git -C "$source" -c user.name=test -c user.email=test@example.invalid commit -qm "$marker"
}

setup_sandbox() {
  sandbox="$tmp/$1"
  fake="$sandbox/fake"
  mkdir -p "$sandbox/backups" "$sandbox/secrets" "$fake"
  chmod 0700 "$sandbox/backups"
  printf 'DB_PASSWORD=do-not-print-this-secret\n' > "$sandbox/secrets/production.env"
  chmod 0400 "$sandbox/secrets/production.env"
  make_source "$sandbox/app" "legacy-$1"
  legacy_sha=$(git -C "$sandbox/app" rev-parse HEAD)
}

run_remote() {
  env PATH="$support:$PATH" SHORTLINK_ROOT="$sandbox" SHORTLINK_MINIMUM_FREE_KB=0 \
    SHORTLINK_FAKE_DOCKER_DIR="$fake" SHORTLINK_FAKE_LEGACY_SHA="$legacy_sha" bash "$remote" "$@"
}

make_archive() {
  local name=$1 source="$tmp/source-$1"
  make_source "$source" "$name"
  new_sha=$(git -C "$source" rev-parse HEAD)
  archive="$sandbox/incoming-$new_sha.tar"
  git -C "$source" archive --format=tar "$new_sha" > "$archive"
  archive_sha=$(sha256sum "$archive" | cut -d ' ' -f 1)
}

copy_base() {
  sandbox="$tmp/$1"
  cp -a "$base" "$sandbox"
  fake="$sandbox/fake"
  : > "$fake/commands"
}

test_dirty_tree() {
  local work="$tmp/dirty"
  mkdir -p "$work/deploy/production"
  cp "$deploy" "$remote" "$work/deploy/production/"
  git -C "$work" init -q
  git -C "$work" add .
  git -C "$work" -c user.name=test -c user.email=test@example.invalid commit -qm initial
  printf '# dirty\n' >> "$work/deploy/production/remote-deployment.sh"
  assert_fails 'dirty tree was accepted' env SHORTLINK_SSH_BIN=false bash "$work/deploy/production/deploy.sh" deploy
  assert_contains "$tmp/out" 'exact clean committed HEAD'
}

test_preflight_boundaries() {
  setup_sandbox preflight-network
  touch "$fake/fail-network"
  assert_fails 'missing edge network was accepted' run_remote preflight
  assert_contains "$tmp/out" 'external Docker network shortlink-edge is missing'
  if grep -Fq 'do-not-print-this-secret' "$tmp/out"; then fail 'preflight exposed a secret value'; fi

  setup_sandbox preflight-write
  mkdir "$sandbox/not-releases"
  ln -s "$sandbox/not-releases" "$sandbox/releases"
  assert_fails 'ambiguous release write path was accepted' run_remote preflight
  assert_contains "$tmp/out" 'deployment path is not safely writable'
}

test_first_legacy_migration() {
  setup_sandbox base
  run_remote preflight > "$tmp/out" 2>&1 || fail 'first legacy migration failed'
  base=$sandbox
  test "$(state_current "$base")" = "$legacy_sha" || fail 'legacy SHA was not made authoritative'
  test -z "$(state_previous "$base")" || fail 'legacy migration invented a previous release'
  test -f "$base/releases/$legacy_sha/source.tar" || fail 'legacy canonical archive was not retained'
  assert_contains "$base/releases/$legacy_sha/manifest" 'frontend_id=sha256:'
  test "$(readlink "$base/current")" = "$base/releases/$legacy_sha" || fail 'legacy current compatibility mirror is wrong'
}

test_partial_and_build_failures() {
  copy_base partial
  make_archive partial-release
  mkdir "$sandbox/releases/$new_sha.partial.crash"
  assert_fails 'partial release state was accepted' run_remote deploy "$new_sha" "$archive_sha" "$archive"
  assert_contains "$tmp/out" 'partial release state already exists'
  test "$(state_current "$sandbox")" = "$legacy_sha" || fail 'partial release changed authoritative state'

  copy_base build-failure
  make_archive build-failure-release
  touch "$fake/fail-build"
  assert_fails 'failed image build was accepted' run_remote deploy "$new_sha" "$archive_sha" "$archive"
  assert_contains "$tmp/out" 'release image build failed'
  test "$(state_current "$sandbox")" = "$legacy_sha" || fail 'build failure changed authoritative state'
}

assert_gate_failure() {
  local name=$1 flag=$2 expected=$3
  copy_base "$name"
  make_archive "$name-release"
  touch "$fake/$flag"
  assert_fails "$name was accepted" run_remote deploy "$new_sha" "$archive_sha" "$archive"
  assert_contains "$tmp/out" "$expected"
  if grep -Fq 'do-not-print-this-secret' "$tmp/out"; then fail "$name exposed a secret value"; fi
  test "$(state_current "$sandbox")" = "$legacy_sha" || fail "$name changed authoritative state"
}

test_backup_restore_gates() {
  assert_gate_failure backup-failure fail-dump 'PostgreSQL backup failed'
  assert_gate_failure integrity-failure fail-integrity 'backup integrity validation failed'
  assert_gate_failure restore-failure fail-restore 'isolated PostgreSQL restore proof failed'
  assert_gate_failure restore-cleanup-failure fail-drop 'isolated restore cleanup failed'
}

test_activation_and_atomic_state_failures() {
  assert_gate_failure health-failure fail-health-after-up 'activation failed'
  assert_contains "$fake/commands" '--no-build'

  copy_base atomic-state
  make_archive atomic-state-release
  touch "$fake/fail-sync-file"
  assert_fails 'failed state fsync was accepted' run_remote deploy "$new_sha" "$archive_sha" "$archive"
  assert_contains "$tmp/out" 'authoritative state transition failed'
  test "$(state_current "$sandbox")" = "$legacy_sha" || fail 'failed atomic state transition changed current'
  assert_contains "$fake/commands" '--no-build'
}

test_post_rename_durability_failures() {
  local mirror_before
  copy_base post-sync-deploy
  mirror_before=$(readlink "$sandbox/current")
  make_archive post-sync-deploy-release
  touch "$fake/fail-sync-directory"
  assert_fails 'deploy accepted post-rename directory sync failure' run_remote deploy "$new_sha" "$archive_sha" "$archive"
  assert_contains "$tmp/out" 'durable state is uncertain'
  assert_not_contains "$tmp/out" "Activated retained release $new_sha"
  test "$(state_current "$sandbox")" = "$new_sha" || fail 'visible deploy state does not reflect completed rename'
  test "$(running_frontend_id "$sandbox")" = "$(release_frontend_id "$sandbox" "$new_sha")" || fail 'uncertain deploy did not preserve newly activated retained image'
  test "$(readlink "$sandbox/current")" = "$mirror_before" || fail 'uncertain deploy updated a non-authoritative mirror'

  copy_base post-sync-rollback
  make_archive post-sync-rollback-release
  run_remote deploy "$new_sha" "$archive_sha" "$archive" >/dev/null 2>&1 || fail 'post-sync rollback setup deployment failed'
  mirror_before=$(readlink "$sandbox/current")
  touch "$fake/fail-sync-directory"
  assert_fails 'rollback accepted post-rename directory sync failure' run_remote rollback
  assert_contains "$tmp/out" 'durable state is uncertain'
  assert_not_contains "$tmp/out" 'Rolled application back to retained release'
  test "$(state_current "$sandbox")" = "$legacy_sha" || fail 'visible rollback state does not reflect completed rename'
  test "$(running_frontend_id "$sandbox")" = "$(release_frontend_id "$sandbox" "$legacy_sha")" || fail 'uncertain rollback did not preserve previous retained image'
  test "$(readlink "$sandbox/current")" = "$mirror_before" || fail 'uncertain rollback updated a non-authoritative mirror'
}

test_success_reuse_tamper_and_rollback() {
  copy_base success
  make_archive successful-release
  run_remote deploy "$new_sha" "$archive_sha" "$archive" > "$tmp/out" 2>&1 || fail 'healthy deployment failed'
  test "$(state_current "$sandbox")" = "$new_sha" || fail 'successful release was not activated'
  test "$(state_previous "$sandbox")" = "$legacy_sha" || fail 'legacy release was not retained as previous'
  test "$(release_frontend_id "$sandbox" "$new_sha")" != "$(release_frontend_id "$sandbox" "$legacy_sha")" || fail 'fake releases reused the same frontend image ID'
  assert_contains "$sandbox/releases/$new_sha/manifest" "frontend_image=shortlink-frontend:$new_sha"
  assert_contains "$sandbox/releases/$new_sha/manifest" 'frontend_id=sha256:'
  assert_contains "$fake/commands" ' pg_restore '
  assert_contains "$fake/commands" 'createdb'
  assert_contains "$fake/commands" '--no-build'

  git -C "$tmp/source-successful-release" archive --format=tar "$new_sha" > "$sandbox/reuse.tar"
  run_remote deploy "$new_sha" "$archive_sha" "$sandbox/reuse.tar" > "$tmp/out" 2>&1 || fail 'verified release reuse failed'
  assert_contains "$tmp/out" 'Reusing verified release'
  test "$(grep -c ' build ' "$fake/commands")" -eq 1 || fail 'complete release was rebuilt during reuse'

  chmod u+w "$sandbox/releases/$new_sha/source.tar"
  printf 'tamper' >> "$sandbox/releases/$new_sha/source.tar"
  assert_fails 'tampered canonical archive was accepted' run_remote preflight
  assert_contains "$tmp/out" 'authoritative deployment state is invalid or ambiguous'

  copy_base rollback
  make_archive rollback-target
  run_remote deploy "$new_sha" "$archive_sha" "$archive" >/dev/null 2>&1 || fail 'rollback setup deployment failed'
  : > "$fake/commands"
  run_remote rollback > "$tmp/out" 2>&1 || fail 'retained-image rollback failed'
  test "$(state_current "$sandbox")" = "$legacy_sha" || fail 'rollback did not activate retained previous release'
  test "$(state_previous "$sandbox")" = "$new_sha" || fail 'rollback did not retain displaced current release'
  test "$(running_frontend_id "$sandbox")" = "$(release_frontend_id "$sandbox" "$legacy_sha")" || fail 'rollback did not run the prior retained frontend image'
  assert_contains "$fake/commands" '--no-build'
  if grep -Fq ' build ' "$fake/commands"; then fail 'rollback rebuilt an image'; fi
}

test_dirty_tree
test_preflight_boundaries
test_first_legacy_migration
test_partial_and_build_failures
test_backup_restore_gates
test_activation_and_atomic_state_failures
test_post_rename_durability_failures
test_success_reuse_tamper_and_rollback
printf 'PASS: SSH deployment workflow\n'
