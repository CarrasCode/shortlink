#!/usr/bin/env bash
set -euo pipefail

script_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
backend_root=$(cd "$script_dir/.." && pwd)
repository_root=$(cd "$backend_root/.." && pwd)
cd "$backend_root"

[[ "$backend_root" == "$repository_root/backend" ]] || {
  printf 'RED: backend root is not repository-root/backend: %s\n' "$backend_root" >&2
  exit 1
}

fail() {
  printf 'RED: %s\n' "$*" >&2
  exit 1
}

for tool in grep java mktemp tail timeout; do
  command -v "$tool" >/dev/null 2>&1 || fail "required tool is unavailable: $tool"
done
[[ -x ./mvnw ]] || fail 'Maven Wrapper is unavailable or not executable'
[[ -f src/test/java/com/shortlink/BackendFoundationTest.java ]] || \
  fail 'Testcontainers smoke harness is unavailable'

java_bin=java
if [[ -n "${JAVA_HOME:-}" ]]; then
  java_bin="$JAVA_HOME/bin/java"
  [[ -x "$java_bin" ]] || fail "JAVA_HOME does not contain an executable Java: $java_bin"
fi
java_version=$("$java_bin" -version 2>&1 | grep -m1 'version' || true)
[[ "$java_version" =~ version\ \"21([.\"]|$) ]] || \
  fail "Java 21 is required (detected: ${java_version:-unknown})"

temp_dir=$(mktemp -d "${TMPDIR:-/tmp}/shortlink-testcontainers-red.XXXXXX")
cleanup() {
  rm -rf "$temp_dir"
}
trap cleanup EXIT

baseline_log="$temp_dir/positive-baseline.log"
if ! timeout --signal=TERM --kill-after=10s 8m ./mvnw \
  -Dtest=BackendFoundationTest test >"$baseline_log" 2>&1; then
  printf 'RED: positive Testcontainers baseline failed; negative evidence is invalid\n' >&2
  tail -n 80 "$baseline_log" >&2
  exit 1
fi

report=target/surefire-reports/TEST-com.shortlink.BackendFoundationTest.xml
rm -f "$report"
marker="$temp_dir/negative-started"
: >"$marker"

forced_image='postgres@sha256:0000000000000000000000000000000000000000000000000000000000000000'
negative_log="$temp_dir/forced-image-pull.log"
reject_negative() {
  printf 'RED: %s\n' "$*" >&2
  tail -n 80 "$negative_log" >&2 || true
  exit 1
}
set +e
timeout --signal=TERM --kill-after=10s 5m ./mvnw --offline \
  -Dtest=BackendFoundationTest \
  -Dshortlink.testcontainers.image="$forced_image" \
  test >"$negative_log" 2>&1
exit_code=$?
set -e

if [[ "$exit_code" -eq 124 || "$exit_code" -eq 137 ]]; then
  reject_negative "forced image-pull probe timed out (exit $exit_code)"
fi
[[ "$exit_code" -eq 1 ]] || reject_negative "forced image-pull probe returned unexpected exit $exit_code"
[[ -s "$report" && "$report" -nt "$marker" ]] || \
  reject_negative 'forced image-pull probe did not create a fresh Surefire report'

grep -Eq '<testsuite[^>]* tests="[1-9][0-9]*"' "$report" || \
  reject_negative 'fresh Surefire evidence does not show an executed test'
grep -Eq '<testsuite[^>]* skipped="0"' "$report" || \
  reject_negative 'fresh Surefire evidence does not show zero skipped tests'
grep -Eq '<testsuite[^>]* (errors|failures)="[1-9][0-9]*"' "$report" || \
  reject_negative 'fresh Surefire evidence does not contain a failure or error'

if grep -Eqi 'COMPILATION ERROR|Could not resolve dependencies|Non-resolvable|No tests matching pattern|Unknown lifecycle phase|Maven Wrapper: Java|Failed to execute goal[^:]+:(compile|testCompile|resolve)' "$negative_log"; then
  reject_negative 'forced image-pull probe failed in the wrapper, build, compilation, or dependency path'
fi
if grep -Eqi 'Failed to verify that image|is not a compatible substitute for|InvalidImageName' "$negative_log" "$report"; then
  reject_negative 'forced image was rejected by compatibility validation before pull/start'
fi
grep -Fq "$forced_image" "$negative_log" "$report" || \
  reject_negative 'forced image reference is absent from fresh failure evidence'
grep -Eqi 'ContainerLaunchException|Could not start container|pull access denied|manifest unknown|manifest.*not found|failed to (pull|resolve).*reference|No such image' \
  "$negative_log" "$report" || reject_negative 'failure lacks causal image pull/start evidence'

printf 'Testcontainers positive baseline and forced image-pull RED evidence passed.\n'
