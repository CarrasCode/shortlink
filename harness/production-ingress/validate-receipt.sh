#!/usr/bin/env bash
set -euo pipefail

test $# -eq 1 || { printf 'usage: %s RECEIPT\n' "$0" >&2; exit 2; }
readonly receipt=$1
declare -A seen=()
readonly required='schema status source_revision infrastructure_revision ingress_validation backup_digest integrity restore flyway caddy_reload secret_values private_endpoints database_rollback unrelated_workloads'
while IFS= read -r line || [[ -n $line ]]; do
  [[ $line == *:* ]] || { printf 'invalid receipt line\n' >&2; exit 1; }
  key=${line%%:*}; value=${line#*:}; value=${value# }
  [[ $key =~ ^[a-z_]+$ && -n ${value//[[:space:]]/} && -z ${seen[$key]+x} ]] || { printf 'invalid, duplicate, or empty receipt field\n' >&2; exit 1; }
  seen[$key]=1
  case $key in
    schema) [[ $value == 'production-receipt/v1' ]] || exit 1 ;;
    status) [[ $value == 'pass' || $value == 'abort' ]] || exit 1 ;;
    source_revision|infrastructure_revision) [[ $value =~ ^[0-9a-f]{40}$ ]] || exit 1 ;;
    backup_digest) [[ $value =~ ^sha256:[0-9a-f]{64}$ ]] || exit 1 ;;
    ingress_validation|integrity|restore|flyway) [[ $value == 'pass' ]] || exit 1 ;;
    caddy_reload) [[ $value == 'authorized-only' ]] || exit 1 ;;
    secret_values|private_endpoints|database_rollback) [[ $value == 'forbidden' ]] || exit 1 ;;
    unrelated_workloads) [[ $value == 'unchanged' ]] || exit 1 ;;
    *) exit 1 ;;
  esac
  [[ $value != *'://' && $value != *'@'* && $value != *'='* && $value != *'-----'* && ! $value =~ (AKIA|ASIA|localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.) ]] || { printf 'receipt contains sensitive endpoint material\n' >&2; exit 1; }
  [[ $key != *password* && $key != *token* && $key != *credential* && $key != *api_key* && $key != *private_key* ]] || exit 1
done < "$receipt"
for key in $required; do [[ -n ${seen[$key]+x} ]] || { printf 'missing receipt field: %s\n' "$key" >&2; exit 1; }; done
