# Design: Bootstrap Backend Foundation

> **Historical layout note:** This completed change artifact documents the pre-relocation root backend layout and remains historical evidence. Formal archival was recorded in Engram; these OpenSpec files remain in place and were not moved to an OpenSpec archive directory. After a later mechanical repository relocation, executable backend paths live under `backend/`; current backend commands run from that directory, for example `(cd backend && ./mvnw verify)`. This note does not rewrite the original acceptance criteria or make the relocation part of this completed change.

## Technical Approach

Create one Java 21/Spring Boot 3 application with JDBC/Flyway startup, Actuator probes, and no business modules. Compose supplies development PostgreSQL; `./mvnw verify` uses a disposable Testcontainer and fails if Docker/PostgreSQL cannot start. The proposal remains within the 400-line review budget.

## Architecture Decisions

| Decision | Choice | Alternatives rejected | Rationale |
|---|---|---|---|
| Boot/build boundary | Spring Boot `3.5.9`, Java `21`, Maven Wrapper using Maven `3.9.11`; parent and Boot plugin manage dependency/plugin versions. | Spring Security, JPA, WebFlux, separate modules, system Maven. | Exact, small boundary with reproducible fresh-checkout verification and HTTP health endpoints. |
| Runtime dependencies | `spring-boot-starter-web`, `spring-boot-starter-actuator`, `spring-boot-starter-jdbc`, `flyway-core`, `flyway-database-postgresql`, PostgreSQL driver (runtime). Test scope: `spring-boot-starter-test`, `testcontainers-junit-jupiter`, `testcontainers-postgresql`. | JPA, manually versioned transitive libraries, Failsafe/custom scripts. | JDBC is sufficient; Boot dependency management avoids version drift; Surefire runs the integration smoke during `verify` without another lifecycle plugin. |
| Database bootstrap | `V1__bootstrap.sql` contains only `SELECT 1;`; Flyway owns `flyway_schema_history`. | Placeholder business tables or a custom schema. | Migration history is a real, idempotent database boundary without inventing domain design. |
| Readiness | Expose `/actuator/health`, `/actuator/health/liveness`, and `/actuator/health/readiness`; readiness includes `readinessState,db`. | Readiness based only on process state or a custom controller. | Flyway must succeed before the context becomes ready; the database indicator makes later database loss visible. |

## Data Flow

```text
docker compose up -d --wait postgres
        └─ healthcheck/pg_isready ─→ PostgreSQL
Spring Boot ─→ DataSource ─→ Flyway V1 ─→ readinessState + db ─→ Actuator HTTP
Testcontainers ─→ test properties ─→ same startup path ─→ SQL + health assertions
```

Compose uses `postgres:16-alpine`, a named local volume, and the escaped `CMD-SHELL` `pg_isready` check. `.env.example` contains safe local defaults; `.env` and `.env.local` are ignored. Properties resolve `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` first. Health details stay hidden; errors identify only non-secret host/database values.

## File Changes

| File | Action | Description |
|---|---|---|
| `pom.xml` | Create | Boot `3.5.9` parent, Java 21 dependencies, and Boot plugin. |
| `.mvn/wrapper/maven-wrapper.properties`, `.mvn/wrapper/maven-wrapper.jar`, `mvnw`, `mvnw.cmd` | Create | Official Wrapper `3.3.4`, pinned Maven `3.9.11`; Unix `mvnw` executable. |
| `src/main/java/com/shortlink/ShortLinkApplication.java` | Create | Minimal application entry point. |
| `src/main/resources/application.yml` | Create | Environment datasource/Flyway settings and Actuator groups. |
| `src/main/resources/db/migration/V1__bootstrap.sql` | Create | `SELECT 1;` bootstrap migration. |
| `docker-compose.yml`, `.env.example` | Create | PostgreSQL service, healthcheck, safe configuration. |
| `.gitignore` | Modify | Ignore local environment files, retain `.env.example`. |
| `src/test/java/com/shortlink/BackendFoundationTest.java` | Create | Database-backed integration smoke test. |

## Interfaces / Contracts

- `GET /actuator/health`: aggregate health; database failure is `DOWN`.
- `GET /actuator/health/readiness`: `UP` only after startup, Flyway, and a successful database check.
- The test asserts exactly one successful version `1` in `flyway_schema_history` and database-backed health/readiness.
- Missing/invalid configuration or failed V1 aborts startup; readiness never succeeds.

## Testing Strategy

| Layer | What to Test | Approach |
|---|---|---|
| Unit | None; no domain logic exists. | Avoid scaffolding tests. |
| Integration | Connectivity, V1, restart/idempotence, health/readiness, and database loss. | `@SpringBootTest(RANDOM_PORT)`, Testcontainers, dynamic properties, JDBC history, and HTTP assertions; stopping the container fails readiness and startup failure makes Maven non-zero. |
| E2E | None; no business endpoint exists. | Deferred. |

## Threat Matrix

This change crosses shell, executable-file, and process-integration boundaries.

| Boundary | Status, response, and required evidence |
|---|---|
| Documentation-like paths | **Applicable:** only `mvnw` is executable; config, SQL, Compose, and Markdown are data. **Safe:** root `./mvnw verify` launches only the wrapper. **Failure:** bad mode fails clearly and launches no data path. **RED:** inspect modes and probe wrapper; assert other paths are non-executable. |
| Git repository selection | **N/A:** no `git -C`, selector, or repository automation. |
| Commit state | **N/A:** no staging or commit command. |
| Push state | **N/A:** no remote, tracking branch, or refspec behavior. |
| PR commands | **N/A:** no PR or composed VCS command. |

### Process and shell boundary controls

Carry each applicable boundary unchanged into tasks and RED evidence:

- **Compose `CMD-SHELL` — Applicable:** Safe: fixed, quoted, escaped `pg_isready`, with no user shell fragments. Failure: non-zero healthcheck keeps the app unready. RED: assert the rendered command and unavailable/invalid database gives non-zero/no readiness.
- **Maven Wrapper — Applicable:** Safe: pinned Maven, checkout-root execution, Java 21, no system Maven. Failure: permission/download/version errors are clear and non-zero. RED: fresh-checkout version probe plus unsupported-Java and permission failures.
- **Testcontainers/Docker — Applicable:** Safe: isolated PostgreSQL properties; no skipped assertions. Failure: unavailable Docker/container makes `verify` non-zero. RED: forced container-start failure must fail Maven, not skip.

## Migration / Rollout

No production migration is required. Flyway applies `V1` once; rollback reverts files and stops Compose, removing only the disposable local volume. No secrets are committed.

## Open Questions

None.
