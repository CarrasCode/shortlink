#!/usr/bin/env bash
set -euo pipefail

root=${SHORTLINK_ROOT:-/srv/shortlink}
env_file="$root/secrets/production.env"
releases="$root/releases"
builds="$root/builds"
backups="$root/backups"
state_file="$root/deployment-state"
compose_rel=deploy/production/compose.yaml
validator_rel=deploy/production/validate-secrets.sh
minimum_free_kb=${SHORTLINK_MINIMUM_FREE_KB:-2097152}
cleanup_paths=()
extracted_workspace=''

log() { printf '%s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
is_sha() { [[ ${1:-} =~ ^[0-9a-f]{40}$ ]]; }
is_image_id() { [[ ${1:-} =~ ^sha256:[0-9a-f]{64}$ ]]; }
cleanup() { local path; for path in "${cleanup_paths[@]}"; do test -n "$path" && rm -rf "$path"; done; }
trap cleanup EXIT

manifest_value() {
  local manifest=$1 key=$2
  test "$(grep -c "^$key=" "$manifest")" -eq 1 || return 1
  awk -F= -v key="$key" '$1 == key { print substr($0, index($0, "=") + 1) }' "$manifest"
}

image_present() {
  local expected=$1 actual
  actual=$(docker image inspect --format '{{.Id}}' "$expected" 2>/dev/null) || return 1
  test "$actual" = "$expected"
}

release_valid() {
  local revision=$1 release="$releases/$1" manifest archive_sha override_sha frontend_id backend_id
  is_sha "$revision" && test -d "$release" && test ! -L "$release" || return 1
  test -f "$release/source.tar" && test ! -L "$release/source.tar" && test -f "$release/manifest" && test -f "$release/compose.images.yaml" || return 1
  manifest="$release/manifest"
  test "$(manifest_value "$manifest" schema)" = 'shortlink-release/v2' || return 1
  test "$(manifest_value "$manifest" revision)" = "$revision" || return 1
  archive_sha=$(manifest_value "$manifest" archive_sha256) || return 1
  [[ $archive_sha =~ ^[0-9a-f]{64}$ ]] || return 1
  test "$(sha256sum "$release/source.tar" | cut -d ' ' -f 1)" = "$archive_sha" || return 1
  override_sha=$(manifest_value "$manifest" compose_override_sha256) || return 1
  test "$(sha256sum "$release/compose.images.yaml" | cut -d ' ' -f 1)" = "$override_sha" || return 1
  test "$(manifest_value "$manifest" frontend_image)" = "shortlink-frontend:$revision" || return 1
  test "$(manifest_value "$manifest" backend_image)" = "shortlink-backend:$revision" || return 1
  frontend_id=$(manifest_value "$manifest" frontend_id) && backend_id=$(manifest_value "$manifest" backend_id) || return 1
  is_image_id "$frontend_id" && is_image_id "$backend_id" || return 1
  image_present "$frontend_id" && image_present "$backend_id"
}

release_value() { manifest_value "$releases/$1/manifest" "$2"; }

legacy_valid() {
  local revision
  test -d "$root/app" && test -f "$root/app/$compose_rel" && test -f "$root/app/$validator_rel" || return 1
  revision=$(git -C "$root/app" rev-parse --verify 'HEAD^{commit}' 2>/dev/null) || return 1
  is_sha "$revision" && test -z "$(git -C "$root/app" status --porcelain=v1 --untracked-files=all 2>/dev/null)"
}

build_tool_version() {
  local version
  version=$(docker compose version --short 2>/dev/null | tr -cd 'A-Za-z0-9._-')
  test -n "$version" || die 'could not determine Docker Compose version'
  printf 'docker-compose-%s\n' "$version"
}

compose_source() {
  local source=$1 revision=$2 frontend=$3 backend=$4 uid tool override
  local -a files
  shift 4
  uid=$(stat -c '%u' "$env_file")
  tool=$(build_tool_version)
  override="$releases/$revision/compose.images.yaml"
  files=(-f "$source/$compose_rel")
  test ! -f "$override" || files+=(-f "$override")
  SHORTLINK_ENV_FILE="$env_file" SHORTLINK_SECRET_UID="$uid" VCS_REF="$revision" BUILD_TOOL_VERSION="$tool" \
    SHORTLINK_FRONTEND_IMAGE="$frontend" SHORTLINK_BACKEND_IMAGE="$backend" \
    docker compose "${files[@]}" "$@"
}

container_id() { compose_source "$1" "$2" "$3" "$4" ps -q "$5"; }

service_healthy() {
  local source=$1 revision=$2 frontend=$3 backend=$4 service=$5 container running health expected=''
  container=$(container_id "$source" "$revision" "$frontend" "$backend" "$service")
  test -n "$container" || return 1
  running=$(docker inspect --format '{{.State.Running}}' "$container" 2>/dev/null)
  health=$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}missing{{end}}' "$container" 2>/dev/null)
  test "$running" = true && test "$health" = healthy || return 1
  if test "$service" = frontend && is_image_id "$frontend"; then expected=$frontend; fi
  if test "$service" = backend && is_image_id "$backend"; then expected=$backend; fi
  test -z "$expected" || test "$(docker inspect --format '{{.Image}}' "$container")" = "$expected"
}

services_healthy() {
  local source=$1 revision=$2 frontend=$3 backend=$4 mode=${5:-all} service
  service_healthy "$source" "$revision" "$frontend" "$backend" postgres || return 1
  test "$mode" = rollback && return 0
  for service in backend frontend; do service_healthy "$source" "$revision" "$frontend" "$backend" "$service" || return 1; done
}

extract_release() {
  local revision=$1 workspace
  extracted_workspace=''
  release_valid "$revision" || return 1
  workspace="$builds/use-$revision-$$-${RANDOM:-0}"
  mkdir "$workspace" || return 1
  cleanup_paths+=("$workspace")
  tar --no-same-owner --no-same-permissions -xf "$releases/$revision/source.tar" -C "$workspace" || return 1
  test -f "$workspace/$compose_rel" && test -f "$workspace/$validator_rel" || return 1
  extracted_workspace=$workspace
}

state_value() {
  local key=$1
  test -f "$state_file" && test ! -L "$state_file" || return 1
  test "$(grep -c "^$key=" "$state_file")" -eq 1 || return 1
  awk -F= -v key="$key" '$1 == key { print substr($0, index($0, "=") + 1) }' "$state_file"
}

state_valid() {
  local current previous current_manifest previous_manifest
  test -f "$state_file" && test ! -L "$state_file" || return 1
  test "$(wc -l < "$state_file")" -eq 5 || return 1
  test "$(state_value schema)" = 'shortlink-deployment-state/v1' || return 1
  current=$(state_value current) && previous=$(state_value previous) || return 1
  current_manifest=$(state_value current_manifest_sha256) && previous_manifest=$(state_value previous_manifest_sha256) || return 1
  is_sha "$current" && release_valid "$current" || return 1
  test "$(sha256sum "$releases/$current/manifest" | cut -d ' ' -f 1)" = "$current_manifest" || return 1
  test -z "$previous" && test -z "$previous_manifest" && return 0
  test "$previous" != "$current" && is_sha "$previous" && release_valid "$previous" || return 1
  test "$(sha256sum "$releases/$previous/manifest" | cut -d ' ' -f 1)" = "$previous_manifest"
}

write_state() {
  local current=$1 previous=$2 temporary="$root/.deployment-state.$$" current_manifest previous_manifest=''
  is_sha "$current" && release_valid "$current" || return 1
  test -z "$previous" || { test "$previous" != "$current" && is_sha "$previous" && release_valid "$previous"; } || return 1
  current_manifest=$(sha256sum "$releases/$current/manifest" | cut -d ' ' -f 1)
  test -z "$previous" || previous_manifest=$(sha256sum "$releases/$previous/manifest" | cut -d ' ' -f 1)
  test ! -e "$temporary" && test ! -L "$temporary" || return 1
  umask 077
  printf 'schema=shortlink-deployment-state/v1\ncurrent=%s\ncurrent_manifest_sha256=%s\nprevious=%s\nprevious_manifest_sha256=%s\n' \
    "$current" "$current_manifest" "$previous" "$previous_manifest" > "$temporary"
  sync -f "$temporary" || { rm -f "$temporary"; return 1; }
  mv -Tf "$temporary" "$state_file" || { rm -f "$temporary"; return 1; }
  sync -f "$root" || return 2
}

update_mirrors() {
  local current=$1 previous=$2 temporary
  temporary="$root/.current.$$"
  if ! ln -s "$releases/$current" "$temporary" || ! mv -Tf "$temporary" "$root/current"; then rm -f "$temporary"; log 'WARNING: current compatibility symlink was not updated'; fi
  if test -z "$previous"; then rm -f "$root/previous" || log 'WARNING: previous compatibility symlink was not removed'; return 0; fi
  temporary="$root/.previous.$$"
  ln -s "$releases/$previous" "$temporary" && mv -Tf "$temporary" "$root/previous" || log 'WARNING: previous compatibility symlink was not updated'
}

write_probe() {
  local directory=$1 probe="$1/.shortlink-write.$$"
  test -d "$directory" && test ! -L "$directory" && test -w "$directory" || return 1
  (umask 077; : > "$probe") && rm -f "$probe"
}

base_preflight() {
  local available env_uid directory
  command -v docker >/dev/null 2>&1 || die 'Docker is not installed'
  docker compose version >/dev/null 2>&1 || die 'Docker Compose is unavailable'
  test -d "$root" && test ! -L "$root" || die 'production root is missing or ambiguous'
  mkdir -p "$releases" "$builds"
  for directory in "$root" "$releases" "$builds" "$backups"; do write_probe "$directory" || die "deployment path is not safely writable: $directory"; done
  test "$(stat -c '%a' "$backups")" = 700 || die 'backup directory must be mode 0700'
  test -f "$env_file" || die "production env file is missing at $env_file"
  test "$(stat -c '%a' "$env_file")" = 400 || die 'production env file must be mode 0400'
  env_uid=$(stat -c '%u' "$env_file")
  test "$env_uid" = "$(id -u)" || die 'production env file owner must match the deployment UID'
  docker network inspect shortlink-edge >/dev/null 2>&1 || die 'external Docker network shortlink-edge is missing'
  available=$(df -Pk "$root" | awk 'NR == 2 { print $4 }')
  [[ $available =~ ^[0-9]+$ ]] && test "$available" -ge "$minimum_free_kb" || die 'insufficient disk space for release and image builds'
}

write_image_override() {
  printf 'services:\n  frontend:\n    image: ${SHORTLINK_FRONTEND_IMAGE:?SHORTLINK_FRONTEND_IMAGE is required}\n  backend:\n    image: ${SHORTLINK_BACKEND_IMAGE:?SHORTLINK_BACKEND_IMAGE is required}\n' > "$1"
}

write_manifest() {
  local destination=$1 revision=$2 archive_sha=$3 override_sha=$4 frontend_id=$5 backend_id=$6
  printf 'schema=shortlink-release/v2\nrevision=%s\narchive_sha256=%s\ncompose_override_sha256=%s\nbuild_tool=%s\nfrontend_image=shortlink-frontend:%s\nfrontend_id=%s\nbackend_image=shortlink-backend:%s\nbackend_id=%s\n' \
    "$revision" "$archive_sha" "$override_sha" "$(build_tool_version)" "$revision" "$frontend_id" "$revision" "$backend_id" > "$destination"
}

migrate_legacy() {
  local revision partial archive_sha override_sha frontend_container backend_container frontend_id backend_id
  legacy_valid || die 'no authoritative deployment state and legacy app is not a clean committed source'
  revision=$(git -C "$root/app" rev-parse --verify 'HEAD^{commit}')
  services_healthy "$root/app" "$revision" shortlink-frontend-local shortlink-backend-local all || die 'legacy PostgreSQL, backend, and frontend services must be healthy'
  frontend_container=$(container_id "$root/app" "$revision" shortlink-frontend-local shortlink-backend-local frontend)
  backend_container=$(container_id "$root/app" "$revision" shortlink-frontend-local shortlink-backend-local backend)
  frontend_id=$(docker inspect --format '{{.Image}}' "$frontend_container")
  backend_id=$(docker inspect --format '{{.Image}}' "$backend_container")
  is_image_id "$frontend_id" && is_image_id "$backend_id" || die 'legacy application images are not content-addressed'
  test "$(docker image inspect --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' "$frontend_id")" = "$revision" || die 'legacy frontend image revision does not match source'
  test "$(docker image inspect --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' "$backend_id")" = "$revision" || die 'legacy backend image revision does not match source'
  test ! -e "$releases/$revision" || die 'legacy release destination already exists and is ambiguous'
  partial="$releases/$revision.partial.$$"
  mkdir "$partial"
  cleanup_paths+=("$partial")
  git -C "$root/app" archive --format=tar "$revision" > "$partial/source.tar"
  archive_sha=$(sha256sum "$partial/source.tar" | cut -d ' ' -f 1)
  docker image tag "$frontend_id" "shortlink-frontend:$revision"
  docker image tag "$backend_id" "shortlink-backend:$revision"
  write_image_override "$partial/compose.images.yaml"
  override_sha=$(sha256sum "$partial/compose.images.yaml" | cut -d ' ' -f 1)
  write_manifest "$partial/manifest" "$revision" "$archive_sha" "$override_sha" "$frontend_id" "$backend_id"
  chmod 0444 "$partial/source.tar" "$partial/compose.images.yaml" "$partial/manifest"
  mv "$partial" "$releases/$revision"
  write_state "$revision" '' || die 'legacy deployment state durability could not be confirmed; the state file may already exist'
  update_mirrors "$revision" ''
  log "Migrated legacy deployment into retained release $revision"
}

ensure_state() {
  if test -e "$state_file" || test -L "$state_file"; then state_valid || die 'authoritative deployment state is invalid or ambiguous'
  else migrate_legacy; fi
}

preflight() {
  local mode=${1:-all} current workspace frontend_id backend_id
  base_preflight
  ensure_state
  current=$(state_value current)
  extract_release "$current" || die 'current release archive or manifest failed integrity validation'
  workspace=$extracted_workspace
  bash "$workspace/$validator_rel" "$env_file" >/dev/null || die 'production secret validation failed'
  frontend_id=$(release_value "$current" frontend_id)
  backend_id=$(release_value "$current" backend_id)
  services_healthy "$workspace" "$current" "$frontend_id" "$backend_id" "$mode" || die 'required current services or retained image bindings are not healthy'
  log 'Remote preflight passed'
}

prepare_release() {
  local revision=$1 expected_archive_sha=$2 incoming=$3 release partial workspace override_sha frontend_tag backend_tag frontend_id backend_id label
  is_sha "$revision" || die 'release revision must be a full Git SHA'
  [[ $expected_archive_sha =~ ^[0-9a-f]{64}$ ]] || die 'release archive digest is invalid'
  test -f "$incoming" && test ! -L "$incoming" || die 'incoming release archive is missing or ambiguous'
  test "$(sha256sum "$incoming" | cut -d ' ' -f 1)" = "$expected_archive_sha" || die 'incoming release archive digest mismatch'
  release="$releases/$revision"
  if test -e "$release" || test -L "$release"; then
    release_valid "$revision" || die 'existing release archive, manifest, or retained images failed validation'
    test "$(release_value "$revision" archive_sha256)" = "$expected_archive_sha" || die 'existing release archive digest differs'
    rm -f "$incoming"
    log "Reusing verified release $revision"
    return
  fi
  shopt -s nullglob
  local partials=("$release".partial.*)
  test "${#partials[@]}" -eq 0 || die 'partial release state already exists'
  partial="$release.partial.$$"
  workspace="$builds/build-$revision-$$"
  mkdir "$partial" "$workspace"
  cleanup_paths+=("$partial" "$workspace")
  mv "$incoming" "$partial/source.tar"
  tar --no-same-owner --no-same-permissions -xf "$partial/source.tar" -C "$workspace"
  test -f "$workspace/$compose_rel" && test -f "$workspace/$validator_rel" || die 'release archive lacks production runtime files'
  bash "$workspace/$validator_rel" "$env_file" >/dev/null || die 'new release secret validation failed'
  frontend_tag="shortlink-frontend:$revision"
  backend_tag="shortlink-backend:$revision"
  compose_source "$workspace" "$revision" "$frontend_tag" "$backend_tag" build frontend backend || die 'release image build failed'
  frontend_id=$(docker image inspect --format '{{.Id}}' "$frontend_tag")
  backend_id=$(docker image inspect --format '{{.Id}}' "$backend_tag")
  is_image_id "$frontend_id" && is_image_id "$backend_id" || die 'built images are not content-addressed'
  for label in "$frontend_tag" "$backend_tag"; do
    test "$(docker image inspect --format '{{ index .Config.Labels "org.opencontainers.image.revision" }}' "$label")" = "$revision" || die 'built image revision label mismatch'
  done
  write_image_override "$partial/compose.images.yaml"
  override_sha=$(sha256sum "$partial/compose.images.yaml" | cut -d ' ' -f 1)
  write_manifest "$partial/manifest" "$revision" "$expected_archive_sha" "$override_sha" "$frontend_id" "$backend_id"
  chmod 0444 "$partial/source.tar" "$partial/compose.images.yaml" "$partial/manifest"
  mv "$partial" "$release"
  release_valid "$revision" || die 'completed release failed archive, manifest, or image validation'
  log "Built and retained release $revision"
}

backup_and_restore_gate() {
  local source=$1 revision=$2 frontend=$3 backend=$4 timestamp backup temporary errors restore_db
  timestamp=$(date -u +%Y%m%dT%H%M%SZ)
  backup="$backups/shortlink-$timestamp-before-$revision.dump"
  temporary="$backup.tmp.$$"
  errors="$backup.error.$$"
  restore_db="shortlink_restore_${timestamp//[^0-9]/}_$$"
  test ! -e "$backup" || die 'PostgreSQL backup target already exists'
  umask 077
  if ! compose_source "$source" "$revision" "$frontend" "$backend" exec -T postgres sh -c 'exec pg_dump --format=custom --no-owner --no-privileges --username="$POSTGRES_USER" --dbname="$POSTGRES_DB"' > "$temporary" 2> "$errors"; then
    rm -f "$temporary" "$errors"; die 'PostgreSQL backup failed; database output was suppressed'
  fi
  test -s "$temporary" || { rm -f "$temporary" "$errors"; die 'PostgreSQL backup is empty'; }
  if ! compose_source "$source" "$revision" "$frontend" "$backend" exec -T postgres pg_restore --list < "$temporary" >/dev/null 2>> "$errors"; then
    rm -f "$temporary" "$errors"; die 'PostgreSQL backup integrity validation failed; details were suppressed'
  fi
  if ! compose_source "$source" "$revision" "$frontend" "$backend" exec -T postgres sh -c 'createdb --username="$POSTGRES_USER" "$1"' _ "$restore_db" >/dev/null 2>> "$errors"; then
    rm -f "$temporary" "$errors"; die 'isolated restore database creation failed; details were suppressed'
  fi
  if ! compose_source "$source" "$revision" "$frontend" "$backend" exec -T postgres sh -c 'pg_restore --exit-on-error --no-owner --no-privileges --username="$POSTGRES_USER" --dbname="$1"' _ "$restore_db" < "$temporary" >/dev/null 2>> "$errors" || \
     ! compose_source "$source" "$revision" "$frontend" "$backend" exec -T postgres sh -c 'psql --username="$POSTGRES_USER" --dbname="$1" --tuples-only --command="select 1"' _ "$restore_db" >/dev/null 2>> "$errors"; then
    compose_source "$source" "$revision" "$frontend" "$backend" exec -T postgres sh -c 'dropdb --if-exists --force --username="$POSTGRES_USER" "$1"' _ "$restore_db" >/dev/null 2>&1 || true
    rm -f "$temporary" "$errors"; die 'isolated PostgreSQL restore proof failed; details were suppressed'
  fi
  if ! compose_source "$source" "$revision" "$frontend" "$backend" exec -T postgres sh -c 'dropdb --force --username="$POSTGRES_USER" "$1"' _ "$restore_db" >/dev/null 2>> "$errors"; then
    rm -f "$temporary" "$errors"; die 'isolated restore cleanup failed; details were suppressed'
  fi
  rm -f "$errors"
  chmod 0600 "$temporary"
  mv "$temporary" "$backup"
  test -s "$backup" && test "$(stat -c '%a' "$backup")" = 600 || die 'PostgreSQL backup could not be finalized safely'
  log "Created and isolated-restored local PostgreSQL backup $backup"
}

activate_release() {
  local revision=$1 mode=${2:-all} workspace frontend_id backend_id
  extract_release "$revision" || return 1
  workspace=$extracted_workspace
  frontend_id=$(release_value "$revision" frontend_id)
  backend_id=$(release_value "$revision" backend_id)
  bash "$workspace/$validator_rel" "$env_file" >/dev/null || return 1
  if test "$mode" = application; then
    compose_source "$workspace" "$revision" "$frontend_id" "$backend_id" up -d --no-build --remove-orphans --wait --no-deps frontend backend || return 1
  else
    compose_source "$workspace" "$revision" "$frontend_id" "$backend_id" up -d --no-build --remove-orphans --wait || return 1
  fi
  services_healthy "$workspace" "$revision" "$frontend_id" "$backend_id" all
}

deploy_release() {
  local revision=$1 archive_sha=$2 incoming=$3 current workspace frontend_id backend_id state_result
  preflight all
  current=$(state_value current)
  prepare_release "$revision" "$archive_sha" "$incoming"
  if test "$current" = "$revision"; then log "Release $revision is already active and healthy"; return; fi
  extract_release "$current" || die 'current release could not be extracted for backup'
  workspace=$extracted_workspace
  frontend_id=$(release_value "$current" frontend_id)
  backend_id=$(release_value "$current" backend_id)
  backup_and_restore_gate "$workspace" "$current" "$frontend_id" "$backend_id"
  if ! activate_release "$revision" all; then
    printf 'ERROR: activation failed; authoritative state remains unchanged\n' >&2
    activate_release "$current" application && printf 'Prior retained application images restored; database was not rolled back\n' >&2 || printf 'ERROR: prior retained application restoration failed; database was not rolled back\n' >&2
    return 1
  fi
  if write_state "$revision" "$current"; then :; else
    state_result=$?
    if test "$state_result" -eq 2; then
      printf 'ERROR: authoritative state was renamed but parent-directory durability sync failed; durable state is uncertain and release %s remains running\n' "$revision" >&2
    else
      printf 'ERROR: authoritative state transition failed before commit; restoring prior retained application images\n' >&2
      activate_release "$current" application || printf 'ERROR: prior retained application restoration failed; database was not rolled back\n' >&2
    fi
    return 1
  fi
  update_mirrors "$revision" "$current"
  log "Activated retained release $revision"
}

rollback_release() {
  local current previous state_result
  preflight rollback
  current=$(state_value current)
  previous=$(state_value previous)
  test -n "$previous" || die 'no retained previous release is available'
  if ! activate_release "$previous" application; then
    printf 'ERROR: retained rollback images failed activation; authoritative state remains unchanged\n' >&2
    activate_release "$current" application || printf 'ERROR: current retained application restoration also failed; database was not rolled back\n' >&2
    return 1
  fi
  if write_state "$previous" "$current"; then :; else
    state_result=$?
    if test "$state_result" -eq 2; then
      printf 'ERROR: rollback state was renamed but parent-directory durability sync failed; durable state is uncertain and retained release %s remains running\n' "$previous" >&2
    else
      printf 'ERROR: rollback state transition failed before commit; restoring current retained application images\n' >&2
      activate_release "$current" application || printf 'ERROR: current retained application restoration also failed; database was not rolled back\n' >&2
    fi
    return 1
  fi
  update_mirrors "$previous" "$current"
  log "Rolled application back to retained release $previous; database was not rolled back"
}

main() {
  case "${1:-}" in
    preflight) test "$#" -eq 1 || die 'invalid preflight arguments'; preflight all ;;
    deploy) test "$#" -eq 4 || die 'invalid deploy arguments'; deploy_release "$2" "$3" "$4" ;;
    rollback) test "$#" -eq 1 || die 'invalid rollback arguments'; rollback_release ;;
    *) die 'usage: remote-deployment.sh preflight|deploy <sha> <archive-sha256> <archive>|rollback' ;;
  esac
}

if test "${SHORTLINK_SOURCE_ONLY:-0}" != 1; then main "$@"; fi
