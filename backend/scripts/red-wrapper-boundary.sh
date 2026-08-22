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

targets=(
  pom.xml
  .mvn/wrapper/maven-wrapper.properties
  .mvn/wrapper/maven-wrapper.jar
  mvnw
  mvnw.cmd
)

for target in "${targets[@]}"; do
  [[ -e "$target" ]] || { printf 'RED: missing wrapper target: %s\n' "$target" >&2; exit 1; }
done

[[ -x mvnw ]] || { printf 'RED: mvnw is not executable\n' >&2; exit 1; }
[[ ! -x mvnw.cmd ]] || { printf 'RED: mvnw.cmd must not be executable\n' >&2; exit 1; }

grep -Fq '<java.version>21</java.version>' pom.xml
grep -Fq '<version>3.5.9</version>' pom.xml
grep -Fq 'apache-maven-3.9.11-bin.zip' .mvn/wrapper/maven-wrapper.properties

printf 'Wrapper boundary passed.\n'
