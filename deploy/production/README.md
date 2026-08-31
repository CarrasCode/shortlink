# Production SSH Deployment

Deploy an exact clean commit to the existing ShortLink VPS. The workflow retains the canonical Git archive and content-addressed frontend/backend images for each release, then activates those images without rebuilding them.

## Deploy

```bash
deploy/production/deploy.sh deploy
```

The default SSH alias is `contaboServer`. Override it explicitly when needed:

```bash
deploy/production/deploy.sh deploy operator@example.net
SHORTLINK_SSH_HOST=operator@example.net deploy/production/deploy.sh deploy
```

Deployment performs these gates in order:

1. Require a clean committed local `HEAD` and transmit only its `git archive`.
2. Preflight Docker, Compose, the protected env file, `shortlink-edge`, disk space, and write access to all deployment paths.
3. Retain `/srv/shortlink/releases/<sha>/source.tar`, reverify its SHA-256 on every use, and reject partial or conflicting releases.
4. Build `shortlink-frontend:<sha>` and `shortlink-backend:<sha>` once, validate their revision labels, and record their content-addressed image IDs in the release manifest.
5. Create a mode `0600` PostgreSQL custom dump, run `pg_restore --list`, restore it into an isolated temporary database, query that database, and remove it.
6. Activate the manifest-bound image IDs with `docker compose up -d --no-build --remove-orphans --wait` and validate service health plus running image IDs.
7. Commit `/srv/shortlink/deployment-state` with temporary-file fsync, rename, and parent-directory fsync. The `current` and `previous` symlinks are compatibility mirrors only and are never deployment authority.

The first managed deployment converts a clean `/srv/shortlink/app` checkout and its healthy running image IDs into a retained release before accepting a new release.

## Roll Back

```bash
deploy/production/deploy.sh rollback
deploy/production/deploy.sh rollback operator@example.net
```

Rollback is application-only. It activates the retained `previous` manifest image IDs with `--no-build`, validates health and image bindings, then commits the authoritative state through the required sync sequence. It never rebuilds from source and never rolls PostgreSQL data or Flyway migrations back.

## Uncertain State

Failure before activation or state rename retains the current known-good release. If state rename succeeds but its required parent-directory fsync fails, the command fails without a success claim, the validated target remains running, mirrors remain unchanged, and authoritative-state durability across a crash is uncertain.

Do not rerun deploy or rollback and do not edit `deployment-state`, `current`, or `previous`. Capture this read-only reconciliation evidence first:

```bash
ssh contaboServer '
  set -eu
  state=/srv/shortlink/deployment-state
  current=$(sed -n "s/^current=//p" "$state")
  test "${#current}" -eq 40
  case "$current" in *[!0-9a-f]*) exit 1 ;; esac
  sed -n -e "/^current=/p" -e "/^current_manifest_sha256=/p" -e "/^previous=/p" -e "/^previous_manifest_sha256=/p" "$state"
  sed -n -e "/^frontend_id=/p" -e "/^backend_id=/p" "/srv/shortlink/releases/$current/manifest"
  for service in frontend backend; do
    container=$(docker ps -q --filter "label=com.docker.compose.project=shortlink-production" --filter "label=com.docker.compose.service=$service")
    test -n "$container"
    docker inspect --format "{{.Name}} {{.Image}}" "$container"
  done
'
```

Preserve the output and obtain a maintainer decision before any mutation. No automatic reconciliation command exists.

## Prerequisites

- The deployment account can write `/srv/shortlink`, `releases`, `builds`, `backups`, the incoming archive path, and the atomic state path.
- `/srv/shortlink/secrets/production.env` is owned by the deployment UID with mode `0400`.
- `/srv/shortlink/backups` exists, is writable by the deployment UID, and has mode `0700`.
- Docker with Compose is available, `shortlink-edge` exists, and at least 2 GiB is free under `/srv/shortlink`.
- PostgreSQL is healthy. Normal deployment also requires healthy current frontend/backend services.
- Retained image IDs must remain present locally; do not prune deployment images outside an explicit retention procedure.

## Accepted Limitations

- Backups currently remain unencrypted on the same VPS, protected only by filesystem ownership and mode. This does NOT protect against VPS loss and is NOT disaster recovery.
- Encrypted off-server storage and automated retention are explicitly deferred temporary risks.
- Database rollback is not provided. Forward migrations remain after application rollback.
- Release/image retention cleanup is manual. Monitoring, Caddy changes, DNS/TLS, and high availability are outside this workflow.
- The workflow does not publish images to a registry or transport production secrets.

## Local Verification

These checks use a fake Docker command and temporary Git repositories. They do not SSH or build images:

```bash
bash -n deploy/production/deploy.sh deploy/production/remote-deployment.sh deploy/production/test-deployment-workflow.sh deploy/production/test-support/docker deploy/production/test-support/sync
bash deploy/production/test-runtime-contract.sh
bash deploy/production/test-deployment-workflow.sh
git diff --check
```
