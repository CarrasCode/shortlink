# Verify Local Caddy Client-IP Trust

This isolated harness verifies the Caddy-to-Spring client-IP trust boundary. The pinned Caddy release overwrites a caller-provided internal header before a test-source-only Spring fixture resolves it through the production `AnalyticsConfiguration` and `TrustedCaddyClientIpResolver` wiring.

## Run

From the repository root, run:

```bash
./harness/caddy-trust/verify.sh
```

The script requires Java 21, compiles main and test sources without running tests, copies runtime dependencies into a temporary directory, validates Compose and Caddy, starts the isolated topology, waits up to 30 seconds for `/boundary`, and runs every scenario. It removes temporary dependencies and Compose resources on every exit. A successful run prints one `PASS` line per scenario.

Set `SHORTLINK_CADDY_TRUST_PROJECT` only when a different Compose project name is required. The default is `shortlink-caddy-trust-local`.

## Scenarios

| Path and source | `X-Forwarded-For` | Caller internal header | Expected `header` / `resolved` |
|---|---|---|---|
| Caddy, trusted `.10` | Absent | Malicious | `.10` / `.10` |
| Caddy, trusted `.10` | `198.51.100.23` | Absent | `198.51.100.23` / same |
| Caddy, trusted `.10` | `203.0.113.66, 198.51.100.23` | Absent | `198.51.100.23` / same |
| Caddy, trusted `.10` | `203.0.113.66, 198.51.100.23, 10.254.254.11` | Absent | `198.51.100.23` / same |
| Caddy, untrusted `.12` | `198.51.100.23, 10.254.254.11` | Malicious | `.12` / `.12` |
| Caddy, trusted `.10` | `garbage, 198.51.100.23, not-an-ip` | Absent | `198.51.100.23` / same |
| Caddy, trusted `.10` | `garbage, not-an-ip` | Absent | `.10` / `.10` |
| Direct backend `.4` | N/A | `203.0.113.66` | `203.0.113.66` / `<absent>` |

Every scenario requires an exact HTTP `200` and exact three-line body: `peer`, `header`, and `resolved`, with no trailing newline. Through Caddy, `peer` is always `10.254.253.2`; direct bypass reports `10.254.253.4`. Container logs are bounded failure diagnostics only, never pass evidence. The malformed-chain expectations pin observed semantics for the selected Caddy image rather than claiming malformed input is rejected with HTTP `400`.

## Architecture

The topology has no host ports and uses two internal bridge networks:

| Network | Address | Role |
|---|---|---|
| Edge `10.254.254.0/28` | `10.254.254.2` | Caddy proxy |
| Edge `10.254.254.0/28` | `10.254.254.10` | Trusted caller simulator |
| Edge `10.254.254.0/28` | `10.254.254.11` | Trusted hop represented only in forwarding chains |
| Edge `10.254.254.0/28` | `10.254.254.12` | Untrusted direct caller |
| Backend `10.254.253.0/29` | `10.254.253.2` | Caddy proxy |
| Backend `10.254.253.0/29` | `10.254.253.3` | Test-only Spring fixture |
| Backend `10.254.253.0/29` | `10.254.253.4` | Dedicated direct-bypass caller |

The proxy trusts only edge `.10` and `.11`, parses `X-Forwarded-For` strictly from right to left, and unconditionally overwrites `X-ShortLink-Client-IP` with `{client_ip}`. The Spring fixture trusts only backend `.2`, keeps country resolution disabled, and exposes only `/boundary`. It starts selective servlet/MVC configuration rather than the production application, so persistence, Flyway, security, email, analytics stores, and PostgreSQL do not start. The verifier executes curl inside fixed-address caller containers: the untrusted caller reaches Caddy only from edge `.12`, while the dedicated direct-bypass caller reaches Spring only from backend `.4`.

## Prerequisites

- Docker Engine with the Compose plugin.
- Permission to use the local Docker daemon.
- Java 21 through explicit `JAVA_HOME` or `java` on `PATH`, plus Maven Wrapper dependency access.
- Access to pull the pinned multi-platform Caddy 2.11.4, curl 8.21.0, and Temurin `21.0.8_9-jre-alpine-3.22` manifests.
- The two fixed subnets must not overlap existing Docker networks or host routes.

Run this harness serially. Concurrent runs share fixed subnets and can conflict. The project name isolates cleanup from the root development Compose project.

## Cleanup

Cleanup runs for normal exit and for `INT`, `TERM`, or `HUP`. On failure, the script prints bounded status and proxy/Spring logs before cleanup. The temporary runtime dependency directory is always removed.

If interrupted cleanup cannot reach Docker, recover manually from the repository root:

```bash
docker compose \
  --file harness/caddy-trust/compose.yml \
  --project-directory harness/caddy-trust \
  --project-name "${SHORTLINK_CADDY_TRUST_PROJECT:-shortlink-caddy-trust-local}" \
  down --volumes --remove-orphans
```

## Non-Claims

This harness is local boundary evidence only. The fixture exists under `src/test/java`; it adds no production endpoint and does not enter the production artifact. Running this script does not automatically execute or support a claim that Maven `*IT` tests passed. It does not test or approve production CloudFront behavior, direct-origin denial, TLS, GeoIP resolution, deployment configuration, public availability, privacy compliance, or legal approval.
