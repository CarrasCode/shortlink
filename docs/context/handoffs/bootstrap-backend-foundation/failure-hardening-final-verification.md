# Task Handoff: Failure Hardening & Final Verification

**Sequence:** Delivery 3

**Status:** Completed and formally verified; superseded as an active handoff by [`CURRENT.md`](../../CURRENT.md).

**Subsequent relocation:** Backend assets now live under `backend/`; paths and commands below remain unchanged historical evidence from this delivery.

## Objective

OpenSpec tasks 4.1-4.2 proved that the foundation fails non-zero and never reports false readiness when its configuration, migration, PostgreSQL, Docker, or Testcontainers boundary fails.

## Scope

- In scope: missing/invalid configuration, migration failure, unavailable PostgreSQL, forced Docker/Testcontainers start failure, remaining RED Compose/Testcontainers evidence, all applicable threat probes, final verification, secret/out-of-scope inspection, authored diff size, and per-delivery rollback checks.
- Non-scope: new runtime capability, business URL behavior, auth/JWT, Redis, Kafka, Angular, or changes to Build & Maven Wrapper Foundation or Runtime & PostgreSQL Foundation behavior beyond the minimum negative-test harness needed for tasks 4.1-4.2.
- Rollback boundary: Failure Hardening & Final Verification negative tests and remaining RED/failure-harness changes; preserve integrated Build & Maven Wrapper Foundation and Runtime & PostgreSQL Foundation behavior.

## Dependencies

- Start state: Runtime & PostgreSQL Foundation commit `4d0f568` integrated into `main` with the runnable application and positive database-backed proof.
- Dependency state: fulfilled by Runtime & PostgreSQL Foundation commit `4d0f568` in integrated `main` history.

## Canonical References

- Agent contract: [`AGENTS.md`](../../../../AGENTS.md)
- Context guide: [`docs/context/README.md`](../../README.md)
- Product direction: [`Foundation Non-Goals`](../../../product/shortlink-product-brief.md#foundation-non-goals)
- OpenSpec proposal: [`Risks`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#risks), [`Rollback Plan`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#rollback-plan), and [`Success Criteria`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#success-criteria)
- OpenSpec specification: [`Missing or invalid database configuration`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#scenario-missing-or-invalid-database-configuration), [`Migration failure`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#scenario-migration-failure), [`Database becomes unavailable`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#scenario-database-becomes-unavailable), and [`Verification without PostgreSQL`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#scenario-verification-without-postgresql)
- OpenSpec design: [`Testing Strategy`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#testing-strategy) and [`Threat Matrix`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#threat-matrix)
- OpenSpec tasks: [`Failure hardening and final verification (Phase 4, Delivery 3)`](../../../../openspec/changes/bootstrap-backend-foundation/tasks.md#phase-4-pr-3-failure-hardening-and-final-verification)

## Acceptance Criteria

- [x] Missing/invalid configuration, migration failure, unavailable PostgreSQL, and forced Docker/Testcontainers startup failure each fail non-zero without skipped assertions or false readiness.
- [x] Remaining Compose and Testcontainers RED probes verify escaped fixed shell input, non-ready failure behavior, and no-skip semantics.
- [x] All applicable threat probes and `./mvnw verify` complete with exact results recorded.
- [x] No secrets or out-of-scope modules are present; authored diff size and all per-delivery rollback boundaries are verified.

## Expected Files

| Path | Intended action and responsibility |
|---|---|
| `src/test/java/com/shortlink/BackendFoundationTest.java` | Extend the smoke harness with bounded negative scenarios. |
| `scripts/red-compose-healthcheck.sh` | Complete Compose shell/readiness RED evidence. |
| `scripts/red-testcontainers-no-skip.sh` | Prove forced container startup failure fails verification rather than skipping. |

## Verification Evidence

| Command or inspection | Expected result | Actual result/status |
|---|---|---|
| `scripts/red-compose-healthcheck.sh` | Safe rendered healthcheck is accepted; unavailable/invalid database stays non-ready and non-zero. | Passed with disposable host-port overrides because port 5432 was occupied. |
| `scripts/red-testcontainers-no-skip.sh` | Forced Docker/Testcontainers startup failure makes Maven non-zero with no skip. | Passed; the forced failure was non-zero and was not skipped. |
| `./mvnw verify` | Full positive and negative foundation verification passes under intended conditions. | Passed under Java 21; final verdict PASS WITH WARNINGS. |
| Secret, scope, diff-size, rollback, requirement, and scenario inspections | No secrets/out-of-scope modules; budget and rollback evidence are explicit. | Passed: 8/8 tasks, 5/5 requirements, 11/11 scenarios, 0 blockers, and 0 CRITICAL findings. Evidence revision `sha256:a5b8be5318b7f49275d0a5e48e1d6d4436833538739f7bf1d6d769b5b31fff2d`. |

## Decisions

- Confirmed: Failure Hardening & Final Verification owns negative hardening and final verification; it does not add product behavior.
- Confirmed: failure evidence must distinguish expected non-zero probes from the final successful verification path.
- Confirmed: the change is formally verified and archived in Engram; this handoff is a completed delivery record, not an implementation route.
- Confirmed: actual process-restart proof passed independently but is not durable in JUnit.

## Risks

- Environment failures can resemble expected negative scenarios; assertions must prove the intended boundary failed and was not skipped.
- Destructive database checks must remain isolated to disposable Testcontainers/Compose data.
- Expanding runtime behavior to make tests easier would violate the Failure Hardening & Final Verification rollback and review boundary.
- Retained warning: host port 5432 is occupied; disposable overrides passed.
- Retained warning: Mockito/Byte Buddy emits a known Java 21 warning.
- Retained warning: expected Hikari/Actuator warnings appear during intentional database-loss probes.
- Repository note: local `.codegraph/` metadata is excluded by the root ignore policy and must not enter delivery commits.

## Progress

- Completed: all 8 tasks, 5 requirements, and 11 scenarios passed final verification with no blockers or CRITICAL findings; the change is formally verified and archived in Engram.
- Working-tree state: `main` has base HEAD `7fcd30d`; the current hardening candidate has not been committed, pushed, staged, or opened as a PR.

## Next Action

Follow the repository-hygiene and delivery sequence in [`CURRENT.md`](../../CURRENT.md). Do not restart this completed delivery or create a worktree from this handoff.
