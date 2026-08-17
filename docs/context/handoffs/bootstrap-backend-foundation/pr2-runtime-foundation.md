# Task Handoff: PR 2 Runtime Foundation

**Status:** Blocked on PR 1 integration.

## Objective

Deliver OpenSpec tasks 3.1-3.2 as the runnable Spring Boot/PostgreSQL foundation and its first positive database-backed smoke proof.

## Scope

- In scope: `ShortLinkApplication`, environment-first datasource settings, Flyway `V1`, Compose PostgreSQL readiness, Actuator database-backed health/readiness, positive Testcontainers smoke proof, and enabling Spring Boot repackage.
- Non-scope: business URL behavior, auth/JWT, Redis, Kafka, Angular, and PR 3 negative failure hardening.
- Rollback boundary: PR 2 application, resources, Compose/env configuration, `.gitignore` changes, and positive smoke test; preserve PR 1 build/wrapper files.

## Dependencies

- Start state: PR 1 integrated into `main`, including a validated wrapper/build boundary.
- Blockers: PR 1 is not complete or integrated; no remote is configured for publication.

## Canonical References

- Agent contract: [`AGENTS.md`](../../../../AGENTS.md)
- Context guide: [`docs/context/README.md`](../../README.md)
- Product direction: [`Delivery Sequence`](../../../product/shortlink-product-brief.md#delivery-sequence) and [`Foundation Non-Goals`](../../../product/shortlink-product-brief.md#foundation-non-goals)
- OpenSpec proposal: [`In Scope`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#in-scope) and [`Success Criteria`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#success-criteria)
- OpenSpec specification: [`PostgreSQL development readiness and safe configuration`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#requirement-postgresql-development-readiness-and-safe-configuration), [`Deterministic Flyway V1 history`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#requirement-deterministic-flyway-v1-history), and [`Database-backed Spring health and readiness`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#requirement-database-backed-spring-health-and-readiness)
- OpenSpec design: [`Data Flow`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#data-flow), [`File Changes`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#file-changes), and [`Testing Strategy`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#testing-strategy)
- OpenSpec tasks: [`Phase 3: PR 2 - Runtime foundation and first proof`](../../../../openspec/changes/bootstrap-backend-foundation/tasks.md#phase-3-pr-2-runtime-foundation-and-first-proof)

## Acceptance Criteria

- [ ] The application starts through the PR 1 wrapper, uses environment-first datasource values, and enables Spring Boot repackage now that the main class exists.
- [ ] Compose starts PostgreSQL with the specified readiness check; Flyway applies `V1` once and remains idempotent across restart.
- [ ] Actuator health/readiness reflects database state without exposing secrets.
- [ ] The positive Testcontainers smoke path proves startup, connectivity, migration history, and database-backed health/readiness.
- [ ] No out-of-scope behavior or undocumented product decision is introduced.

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
| `./mvnw test` | Positive smoke proof passes against disposable PostgreSQL. | Blocked; not run. |
| `docker compose config --quiet` | Compose configuration renders successfully. | Blocked; not run. |
| `docker compose up -d --wait postgres` | PostgreSQL reaches its configured healthy state. | Blocked; not run. |
| `./mvnw verify` | Repackaged application and current verification path succeed. | Blocked; not run. |

## Decisions

- Confirmed: PR 2 removes the temporary PR 1 repackage skip when `ShortLinkApplication` is introduced.
- Confirmed: PostgreSQL is authoritative; Flyway owns migration history; committed configuration contains only safe examples/defaults.
- Gaps: none beyond integration and environment availability; refresh all assumptions from canonical OpenSpec after PR 1 integrates.

## Risks

- Docker, image, or dependency availability can block runtime proof; report unavailable or failed rather than passed.
- Incorrect Compose shell escaping or datasource defaults can create false readiness or leak secrets; verify rendered configuration and health output.
- Broadening the smoke harness into PR 3 negative hardening would break the review-unit boundary.

## Progress

- Completed: scope and handoff boundary are defined.
- Remaining: all PR 2 implementation and verification; work must not begin before PR 1 integration.

## Next Action

Wait for PR 1 integration, then refresh from canonical OpenSpec and create the PR 2 branch/worktree.
