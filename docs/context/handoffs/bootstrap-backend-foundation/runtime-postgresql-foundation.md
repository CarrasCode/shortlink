# Task Handoff: Runtime & PostgreSQL Foundation

**Sequence:** Delivery 2

**Status:** Integrated into `main` at durable commit `4d0f568`; completed historical delivery and superseded as active routing by [`CURRENT.md`](../../CURRENT.md).

**Subsequent relocation:** Backend assets now live under `backend/`; paths and commands below remain unchanged historical evidence from this delivery.

## Objective

Deliver OpenSpec tasks 3.1-3.2 as the runnable Spring Boot/PostgreSQL foundation and its first positive database-backed smoke proof.

## Scope

- In scope: `ShortLinkApplication`, environment-first datasource settings, Flyway `V1`, Compose PostgreSQL readiness, Actuator database-backed health/readiness, positive Testcontainers smoke proof, and enabling Spring Boot repackage.
- Non-scope: business URL behavior, auth/JWT, Redis, Kafka, Angular, and Failure Hardening & Final Verification.
- Rollback boundary: revert `4d0f568` before dependent deliveries are integrated; its boundary is the application, resources, Compose/environment configuration, `.gitignore` changes, and positive smoke test introduced by Runtime & PostgreSQL Foundation. Preserve Build & Maven Wrapper Foundation files.

## Dependencies

- Start state: Build & Maven Wrapper Foundation is integrated into `main` at durable commit `bd21de3`, including its validated wrapper/build boundary.
- Integration state: Runtime & PostgreSQL Foundation is integrated into `main` at durable commit `4d0f568`.

## Canonical References

- Agent contract: [`AGENTS.md`](../../../../AGENTS.md)
- Context guide: [`docs/context/README.md`](../../README.md)
- Product direction: [`Delivery Sequence`](../../../product/shortlink-product-brief.md#delivery-sequence) and [`Foundation Non-Goals`](../../../product/shortlink-product-brief.md#foundation-non-goals)
- OpenSpec proposal: [`In Scope`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#in-scope) and [`Success Criteria`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#success-criteria)
- OpenSpec specification: [`PostgreSQL development readiness and safe configuration`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#requirement-postgresql-development-readiness-and-safe-configuration), [`Deterministic Flyway V1 history`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#requirement-deterministic-flyway-v1-history), and [`Database-backed Spring health and readiness`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#requirement-database-backed-spring-health-and-readiness)
- OpenSpec design: [`Data Flow`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#data-flow), [`File Changes`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#file-changes), and [`Testing Strategy`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#testing-strategy)
- OpenSpec tasks: [`Runtime foundation and first proof (Phase 3, Delivery 2)`](../../../../openspec/changes/bootstrap-backend-foundation/tasks.md#phase-3-pr-2--runtime-foundation-and-first-proof)

## Acceptance Criteria

- [x] The application starts through the Build & Maven Wrapper Foundation wrapper, uses environment-first datasource values, and enables Spring Boot repackage now that the main class exists.
- [x] Compose starts PostgreSQL with the specified readiness check; Flyway applies `V1` once and remains idempotent across restart.
- [x] Actuator health/readiness reflects database state without exposing secrets.
- [x] The positive Testcontainers smoke path proves startup, connectivity, migration history, and database-backed health/readiness.
- [x] No out-of-scope behavior or undocumented product decision is introduced.

## Expected Files

| Path | Intended action and responsibility |
|---|---|
| `pom.xml` | Enable Spring Boot repackage for the introduced main class. |
| `src/main/java/com/shortlink/ShortLinkApplication.java` | Add the minimal application entry point. |
| `src/main/resources/application.yml` | Configure datasource, Flyway, and Actuator through safe environment-first values. |
| `src/main/resources/db/migration/V1__bootstrap.sql` | Add the deterministic bootstrap migration. |
| `docker-compose.yml`, `.env.example`, `.gitignore` | Add safe local PostgreSQL configuration and readiness support. |
| `src/test/java/com/shortlink/BackendFoundationTest.java` | Add the positive database-backed Testcontainers smoke proof. |

## Verification Evidence

| Command or inspection | Expected result | Actual result/status |
|---|---|---|
| `./mvnw test` | Positive smoke proof passes against disposable PostgreSQL. | Passed: 3 tests run, 0 failures, 0 errors, 0 skipped. |
| `docker compose config --quiet` | Compose configuration renders successfully. | Passed. |
| Readiness and restart proof with `POSTGRES_PORT=55432` | PostgreSQL reaches its configured healthy state and remains correct across restart. | Passed; port override was required because host port 5432 is externally occupied. |
| `./mvnw verify` | Repackaged application and current verification path succeed. | Passed, including Spring Boot repackage. |
| Native review, durable commit, and integration inspection | Native review approves the bounded delivery and the implementation exists in integrated `main` history. | Native review approved; commit `4d0f568` (`feat: add runtime and PostgreSQL foundation`) is contained in local `main`. |

## Decisions

- Confirmed: Runtime & PostgreSQL Foundation removes the temporary Build & Maven Wrapper Foundation repackage skip when `ShortLinkApplication` is introduced.
- Confirmed: PostgreSQL is authoritative; Flyway owns migration history; committed configuration contains only safe examples/defaults.
- Confirmed: implementation, verification, native review, commit, and integration into `main` are complete at durable commit `4d0f568`.

## Risks

- Docker, image, or dependency availability can block runtime proof; report unavailable or failed rather than passed.
- Incorrect Compose shell escaping or datasource defaults can create false readiness or leak secrets; verify rendered configuration and health output.
- Host port 5432 is externally occupied; local Compose proof succeeded with `POSTGRES_PORT=55432` rather than the default host port.
- Broadening the smoke harness into Failure Hardening & Final Verification would break the review-unit boundary.

## Progress

- Completed: Build & Maven Wrapper Foundation is integrated at `bd21de3`; Runtime & PostgreSQL Foundation implementation, verification, native review, commit, and integration into `main` are complete at `4d0f568`.
- Subsequent outcome: [Failure Hardening & Final Verification](failure-hardening-final-verification.md) completed; the full foundation is formally verified and archived in Engram.

## Next Action

Use [`CURRENT.md`](../../CURRENT.md) for current routing. This historical handoff has no remaining implementation action.
