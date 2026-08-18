# Tasks: Bootstrap Backend Foundation

## Review Workload Forecast
| Field | Value |
|---|---|
| Estimated changed lines | 470–590 authored lines; wrapper binary excluded from estimate |
| 400-line budget risk | High |
| Chained PRs recommended | Yes |
| Suggested split | PR 1 → PR 2 → PR 3 |
| Delivery strategy | auto-chain |
| Chain strategy | stacked-to-main |

Decision needed before apply: No
Chained PRs recommended: Yes
Chain strategy: stacked-to-main
400-line budget risk: High

## Delivery Prerequisite
This baseline commit establishes the local Git repository and `main` branch. Remote hosting does not exist yet; before PR publication configure hosting, add `origin`, and push `main`. This is delivery setup, not product capability.

### Suggested Work Units
| Unit | Boundary and dependency | Focused proof | Runtime harness | Rollback |
|---|---|---|---|---|
| 1 / PR 1 | Build/wrapper; base `main`; PR 2 follows | `./mvnw -version`; Java/mode/permission probes | Checkout-root Java 21 wrapper | `pom.xml`, `.mvn/`, `mvnw*`, `scripts/red-wrapper-boundary.sh`, and the PR 1 `.gitignore` `/target/` rule |
| 2 / PR 2 | App, datasource, Flyway, health/readiness, Compose; merged PR 1; PR 3 follows | `./mvnw test`; migration/Actuator assertions | `docker compose config --quiet && docker compose up -d --wait postgres` | `src/main/`, resources, Compose, env, `.gitignore`, positive smoke |
| 3 / PR 3 | Failure hardening; merged PR 2; final slice | `./mvnw verify` with forced failures | Testcontainers/Docker unavailable | Negative tests and harness changes |

Stacked flow: `main → 📍 PR 1 → PR 2 → PR 3`; each PR targets `main` only after its parent merges, then rebase/retarget to keep the diff clean.

Historical paths and commands below record the checkout-root layout used during foundation delivery. The backend was subsequently relocated mechanically to `backend/`; this record is not rewritten as if delivery originally ran there.

## Phase 1: Delivery and executable RED setup
- [x] 1.1 Initialize local Git and `main` baseline. Remote hosting remains a prerequisite only before PR publication, not a product capability.
- [x] 1.2 RED: create `scripts/red-wrapper-boundary.sh`, `scripts/red-compose-healthcheck.sh`, and `scripts/red-testcontainers-no-skip.sh`; run before target artifacts, expecting non-zero because files are absent; cover wrapper/config/SQL/Compose/Markdown modes, escaped `pg_isready`, and forced Testcontainers failure. PR 1 provides the historical wrapper evidence; recovered final-hardening evidence for the Compose/Testcontainers scripts is recorded in `apply-progress.md`.

## Phase 2: PR 1 — Build and wrapper
- [x] 2.1 Create `pom.xml`, `.mvn/wrapper/maven-wrapper.properties`, `.mvn/wrapper/maven-wrapper.jar`, executable `mvnw`, and `mvnw.cmd` for Boot 3.5.9/Java 21/Maven 3.9.11.
- [x] 2.2 Run wrapper RED probes: only `mvnw` is executable; bad modes, unsupported Java, permission/download errors fail clearly without data-path execution; `./mvnw -version` passes. Exact evidence is recorded in `apply-progress.md`.

## Phase 3: PR 2 — Runtime foundation and first proof
- [x] 3.1 Create `src/main/java/com/shortlink/ShortLinkApplication.java`, enable Spring Boot repackage by removing the PR 1 skip, and add `src/main/resources/application.yml`, `src/main/resources/db/migration/V1__bootstrap.sql`, `docker-compose.yml`, `.env.example`, and `.gitignore` updates with safe env-first settings and escaped `CMD-SHELL pg_isready`. Integrated at `4d0f568` and present on current `main`.
- [x] 3.2 Create `src/test/java/com/shortlink/BackendFoundationTest.java` now (not PR 3); prove boot, datasource, V1 once, restart idempotence, health/readiness UP, database loss DOWN/not-ready, and Compose readiness with `./mvnw test` plus Compose commands. Integrated at `4d0f568` and present on current `main`.

## Phase 4: PR 3 — Failure hardening and final verification
- [x] 4.1 Extend the smoke harness for missing/invalid config, migration failure, unavailable PostgreSQL, and forced Docker/Testcontainers start failure; assert non-zero and never skipped/no false readiness.
- [x] 4.2 Re-run all applicable threat probes and `./mvnw verify`; confirm no secrets or out-of-scope modules, record authored diff size, and verify per-PR rollback boundaries.
