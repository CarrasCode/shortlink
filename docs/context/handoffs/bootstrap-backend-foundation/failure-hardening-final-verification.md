# Task Handoff: Failure Hardening & Final Verification

**Sequence:** Delivery 3

**Status:** Blocked until Runtime & PostgreSQL Foundation commit `4d0f568` is integrated into `main`.

## Objective

Deliver OpenSpec tasks 4.1-4.2 by proving the foundation fails non-zero and never reports false readiness when its configuration, migration, PostgreSQL, Docker, or Testcontainers boundary fails.

## Scope

- In scope: missing/invalid configuration, migration failure, unavailable PostgreSQL, forced Docker/Testcontainers start failure, remaining RED Compose/Testcontainers evidence, all applicable threat probes, final verification, secret/out-of-scope inspection, authored diff size, and per-delivery rollback checks.
- Non-scope: new runtime capability, business URL behavior, auth/JWT, Redis, Kafka, Angular, or changes to Build & Maven Wrapper Foundation or Runtime & PostgreSQL Foundation behavior beyond the minimum negative-test harness needed for tasks 4.1-4.2.
- Rollback boundary: Failure Hardening & Final Verification negative tests and remaining RED/failure-harness changes; preserve integrated Build & Maven Wrapper Foundation and Runtime & PostgreSQL Foundation behavior.

## Dependencies

- Start state: Runtime & PostgreSQL Foundation commit `4d0f568` integrated into `main` with the runnable application and positive database-backed proof.
- Blockers: `4d0f568` is committed and approved but not integrated into `main`; no remote is configured for publication.

## Canonical References

- Agent contract: [`AGENTS.md`](../../../../AGENTS.md)
- Context guide: [`docs/context/README.md`](../../README.md)
- Product direction: [`Foundation Non-Goals`](../../../product/shortlink-product-brief.md#foundation-non-goals)
- OpenSpec proposal: [`Risks`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#risks), [`Rollback Plan`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#rollback-plan), and [`Success Criteria`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#success-criteria)
- OpenSpec specification: [`Missing or invalid database configuration`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#scenario-missing-or-invalid-database-configuration), [`Migration failure`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#scenario-migration-failure), [`Database becomes unavailable`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#scenario-database-becomes-unavailable), and [`Verification without PostgreSQL`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#scenario-verification-without-postgresql)
- OpenSpec design: [`Testing Strategy`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#testing-strategy) and [`Threat Matrix`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#threat-matrix)
- OpenSpec tasks: [`Failure hardening and final verification (Phase 4, Delivery 3)`](../../../../openspec/changes/bootstrap-backend-foundation/tasks.md#phase-4-pr-3-failure-hardening-and-final-verification)

## Acceptance Criteria

- [ ] Missing/invalid configuration, migration failure, unavailable PostgreSQL, and forced Docker/Testcontainers startup failure each fail non-zero without skipped assertions or false readiness.
- [ ] Remaining Compose and Testcontainers RED probes verify escaped fixed shell input, non-ready failure behavior, and no-skip semantics.
- [ ] All applicable threat probes and `./mvnw verify` complete with exact results recorded.
- [ ] No secrets or out-of-scope modules are present; authored diff size and all per-delivery rollback boundaries are verified.

## Expected Files

| Path | Intended action and responsibility |
|---|---|
| `src/test/java/com/shortlink/BackendFoundationTest.java` | Extend the smoke harness with bounded negative scenarios. |
| `scripts/red-compose-healthcheck.sh` | Complete Compose shell/readiness RED evidence. |
| `scripts/red-testcontainers-no-skip.sh` | Prove forced container startup failure fails verification rather than skipping. |

## Verification Evidence

| Command or inspection | Expected result | Actual result/status |
|---|---|---|
| `scripts/red-compose-healthcheck.sh` | Safe rendered healthcheck is accepted; unavailable/invalid database stays non-ready and non-zero. | Blocked; not run. |
| `scripts/red-testcontainers-no-skip.sh` | Forced Docker/Testcontainers startup failure makes Maven non-zero with no skip. | Blocked; not run. |
| `./mvnw verify` | Full positive and negative foundation verification passes under intended conditions. | Blocked; not run. |
| Secret, scope, diff-size, and rollback inspections | No secrets/out-of-scope modules; budget and rollback evidence are explicit. | Blocked; not run. |

## Decisions

- Confirmed: Failure Hardening & Final Verification owns negative hardening and final verification; it does not add product behavior.
- Confirmed: failure evidence must distinguish expected non-zero probes from the final successful verification path.
- Gaps: exact harness edits must be refreshed after Runtime & PostgreSQL Foundation is integrated.

## Risks

- Environment failures can resemble expected negative scenarios; assertions must prove the intended boundary failed and was not skipped.
- Destructive database checks must remain isolated to disposable Testcontainers/Compose data.
- Expanding runtime behavior to make tests easier would violate the Failure Hardening & Final Verification rollback and review boundary.

## Progress

- Completed: scope and handoff boundary are defined; Runtime & PostgreSQL Foundation implementation, verification, native review, and commit are complete at `4d0f568`.
- Remaining: integrate `4d0f568`, then complete global OpenSpec tasks 1.2, 4.1, and 4.2. The complete change is not archive-ready.

## Next Action

Wait for `4d0f568` integration into `main`, then activate Failure Hardening & Final Verification in a fresh context and refresh it from canonical OpenSpec evidence.
