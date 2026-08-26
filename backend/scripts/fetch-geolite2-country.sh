#!/usr/bin/env bash
#
# Attribution and license notice (required by CC-BY-NC-SA-4.0):
# This script downloads the GeoLite2-Country database mirrored at
# https://github.com/wp-statistics/GeoLite2-Country (pinned commit
# 4c5930cb5bb8012487953b7447b3a9f4215727f5). The database is produced by
# MaxMind (https://www.maxmind.com) and is distributed under the Creative
# Commons Attribution-NonCommercial-ShareAlike 4.0 International license.
# ShortLink uses it for non-commercial portfolio purposes only; attribution
# to MaxMind is required and preserved here.
set -euo pipefail

readonly URL='https://raw.githubusercontent.com/wp-statistics/GeoLite2-Country/4c5930cb5bb8012487953b7447b3a9f4215727f5/GeoLite2-Country.mmdb.gz'
readonly COMPRESSED_SHA256='dc23da1ea33771681221f1e03259476c49837d3318056af2e3e8a4722aca2b6b'
readonly DECOMPRESSED_SHA256='ba9a33b56e4c3b61a8df00757e925aac7c59afe757534cf0a32d2f9c6399c9e3'

script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
backend_root=$(cd "$script_dir/.." && pwd)
target_dir=${SHORTLINK_GEODATA_DIR:-"$backend_root/.geodata"}
target_file="$target_dir/GeoLite2-Country.mmdb"

fail() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

for tool in curl gzip sha256sum; do
  command -v "$tool" >/dev/null 2>&1 || fail "required tool is unavailable: $tool"
done

verify_sha256() {
  local expected=$1
  local file=$2
  local label=$3
  local actual
  actual=$(sha256sum "$file" | awk '{print $1}')
  [[ "$actual" == "$expected" ]] || \
    fail "$label SHA-256 mismatch: expected $expected, got $actual"
  printf '%s SHA-256 verified: %s\n' "$label" "$actual"
}

mkdir -p "$target_dir"

temp_gz=$(mktemp "$target_dir/.GeoLite2-Country.XXXXXX.mmdb.gz")
temp_plain="${temp_gz%.gz}"
cleanup() {
  rm -f "$temp_gz" "$temp_plain"
}
trap cleanup EXIT

printf 'Downloading pinned GeoLite2-Country database...\n'
curl -fSL --retry 3 --retry-delay 2 "$URL" -o "$temp_gz" || \
  fail "download failed: $URL"

verify_sha256 "$COMPRESSED_SHA256" "$temp_gz" 'Compressed'

gzip -t "$temp_gz" || fail 'gzip integrity check failed'
gunzip -c "$temp_gz" > "$temp_plain" || fail 'gzip decompression failed'

verify_sha256 "$DECOMPRESSED_SHA256" "$temp_plain" 'Decompressed'

chmod 0644 "$temp_plain"
mv -f "$temp_plain" "$target_file"
rm -f "$temp_gz"
trap - EXIT

printf 'Installed GeoLite2-Country database to %s\n' "$target_file"
printf '\nTo run the backend with country resolution enabled:\n'
printf '  ANALYTICS_COUNTRY_ENABLED=true \\\n'
printf '  ANALYTICS_COUNTRY_DATABASE_PATH=%s \\\n' "$target_file"
printf '  ./mvnw spring-boot:run\n'
