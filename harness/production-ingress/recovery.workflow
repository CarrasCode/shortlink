schema: backup-restore-workflow/v1
source: required
backup: required
upload: required
integrity: required
restore: required
flyway: required
sanitized: required
tool_image: postgres:16-alpine
uploader_image: amazon/aws-cli:2.27.43
restore_target: isolated-temporary-database
backup_destination: configured-off-server-only
retention: daily-30-monthly-12
upload_encryption: server-side-encryption-required
database_rollback: forbidden
production_activation: blocked-until-restore-and-flyway-pass
activation_window: 30-minutes
preconditions: shortlink-and-infrastructure-validation-pass
reload: authorized-safe-caddy-reload-only
abort: validation-failure-or-timeout
rollback: retained-shortlink-and-infrastructure-revisions
unrelated_workloads: unchanged

# Execution is intentionally local-contract-only. Values and credentials are supplied
# by an authorized operator outside this repository; no command is run by this file.
dump_command: pg_dump --format=custom --file=backup.dump
upload_command: aws s3 cp backup.dump s3://configured-destination/REDACTED
restore_command: pg_restore --clean --if-exists --dbname=isolated_restore backup.dump
integrity_command: sha256sum --check backup.sha256
flyway_command: flyway info --configFiles=REDACTED
