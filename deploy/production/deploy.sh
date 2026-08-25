#!/usr/bin/env bash
set -euo pipefail

root=$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)
remote_script="$root/deploy/production/remote-deployment.sh"
action=${1:-}
host=${2:-${SHORTLINK_SSH_HOST:-contaboServer}}
ssh_bin=${SHORTLINK_SSH_BIN:-ssh}
test "$#" -ge 1 && test "$#" -le 2 || { printf 'usage: %s deploy|rollback [ssh-host]\n' "$0" >&2; exit 2; }
test "$action" = deploy || test "$action" = rollback || { printf 'action must be deploy or rollback\n' >&2; exit 2; }
case "$host" in
  ''|-*|*[!A-Za-z0-9._@:\[\]-]*) printf 'invalid SSH host\n' >&2; exit 2 ;;
esac
test -f "$remote_script" || { printf 'remote deployment script is missing\n' >&2; exit 1; }
if test "$action" = rollback; then
  "$ssh_bin" "$host" bash -s -- rollback < "$remote_script"
  printf 'Application rollback activated\n'
  exit
fi
sha=$(git -C "$root" rev-parse --verify 'HEAD^{commit}')
[[ $sha =~ ^[0-9a-f]{40}$ ]] || { printf 'HEAD is not a full Git SHA\n' >&2; exit 1; }
if test -n "$(git -C "$root" status --porcelain=v1 --untracked-files=all)"; then
  printf 'deployment requires an exact clean committed HEAD\n' >&2
  exit 1
fi
archive=$(mktemp)
trap 'rm -f "$archive"' EXIT
git -C "$root" archive --format=tar "$sha" > "$archive"
archive_sha=$(sha256sum "$archive" | cut -d ' ' -f 1)
incoming="/srv/shortlink/.incoming-$sha-$archive_sha.tar"
"$ssh_bin" "$host" bash -s -- preflight < "$remote_script"
"$ssh_bin" "$host" "umask 077; cat > '$incoming'" < "$archive"
"$ssh_bin" "$host" bash -s -- deploy "$sha" "$archive_sha" "$incoming" < "$remote_script"
printf 'Deployment activated: %s\n' "$sha"
