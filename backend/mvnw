#!/bin/sh
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
JAVA=${JAVA_HOME:+"$JAVA_HOME/bin/java"}
JAVA=${JAVA:-java}

if [ ! -x "$JAVA" ] && ! command -v "$JAVA" >/dev/null 2>&1; then
  echo "Maven Wrapper: Java 21 is required; executable not found: $JAVA" >&2
  exit 1
fi

version=$($JAVA -version 2>&1 | sed -nE 's/.*version "([0-9]+).*/\1/p' | head -n 1)
case "$version" in
  21) ;;
  *) echo "Maven Wrapper: Java 21 is required (detected $version)." >&2; exit 1 ;;
esac

exec "$JAVA" -Dmaven.multiModuleProjectDirectory="$ROOT" \
  -classpath "$ROOT/.mvn/wrapper/maven-wrapper.jar" \
  org.apache.maven.wrapper.MavenWrapperMain "$@"
