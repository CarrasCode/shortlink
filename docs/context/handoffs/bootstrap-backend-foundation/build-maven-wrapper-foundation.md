# Task Handoff: Build & Maven Wrapper Foundation

**Sequence:** Delivery 1

**Status:** Integrated into `main` at durable commit `bd21de3`; completed historical delivery and superseded as active routing by [`CURRENT.md`](../../CURRENT.md).

**Subsequent relocation:** Backend assets now live under `backend/`; paths and commands below remain unchanged historical evidence from this delivery.

## Objective

Deliver the reproducible Java 21/Maven build and wrapper boundary for the backend foundation, with the temporary Spring Boot repackage skip validated until Runtime & PostgreSQL Foundation introduces the application main class.

## Scope

- In scope: OpenSpec tasks 2.1-2.2, wrapper boundary evidence, validation/review closure of the bounded repackage correction, and the durable Build & Maven Wrapper Foundation commit.
- Non-scope: application runtime, datasource, Flyway, Compose, Actuator behavior, business URL behavior, auth/JWT, Redis, Kafka, Angular, and Failure Hardening & Final Verification.
- Rollback boundary: revert commit `bd21de3` before dependent slices are integrated; its boundary is `pom.xml`, `.mvn/`, `mvnw`, `mvnw.cmd`, and wrapper-validation evidence for this delivery, without removing later-slice files.

## Dependencies

- Integration state: `main` contains Build & Maven Wrapper Foundation at durable commit `bd21de3`.
- Publication dependency: no remote is configured, so publication remains unavailable.

## Canonical References

- Agent contract: [`AGENTS.md`](../../../../AGENTS.md)
- Context pointer: [`docs/context/CURRENT.md`](../../CURRENT.md)
- Product direction: [`Delivery Sequence`](../../../product/shortlink-product-brief.md#delivery-sequence) and [`Foundation Non-Goals`](../../../product/shortlink-product-brief.md#foundation-non-goals)
- OpenSpec proposal: [`Intent`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#intent), [`Scope`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#scope), and [`Success Criteria`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#success-criteria)
- OpenSpec specification: [`Executable Java and Maven foundation`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#requirement-executable-java-and-maven-foundation)
- OpenSpec design: [`Boot/build boundary`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#architecture-decisions) and [`Maven Wrapper`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#process-and-shell-boundary-controls)
- OpenSpec tasks: [`Build and wrapper (Phase 2, Delivery 1)`](../../../../openspec/changes/bootstrap-backend-foundation/tasks.md#phase-2-pr-1--build-and-wrapper)

## Acceptance Criteria

- [x] `pom.xml` targets Java 21 and Spring Boot 3.5.9; the official wrapper pins Maven 3.9.11 and runs from the checkout root.
- [x] Only `mvnw` is executable among the Build & Maven Wrapper Foundation files, and required wrapper failure probes fail clearly without executing data paths.
- [x] Spring Boot repackage is explicitly skipped only for this delivery and is assigned to Runtime & PostgreSQL Foundation for enablement when `ShortLinkApplication` exists.
- [x] The correction is functionally validated and native review reaches an allow result.
- [x] No out-of-scope behavior or undocumented product decision is introduced.

## Expected Files

| Path | Intended action and responsibility |
|---|---|
| `pom.xml` | Create the pinned build; temporarily skip Spring Boot repackage for this no-main-class delivery. |
| `.mvn/wrapper/maven-wrapper.properties` | Pin the Maven distribution. |
| `.mvn/wrapper/maven-wrapper.jar` | Provide the official wrapper binary. |
| `mvnw`, `mvnw.cmd` | Provide Unix and Windows wrapper launchers; only `mvnw` is executable. |
| `scripts/red-wrapper-boundary.sh` | Capture wrapper mode and failure-boundary checks. |

## Verification Evidence

| Command or inspection | Expected result | Actual result/status |
|---|---|---|
| R3-001 immutable targeted validation | The bounded repackage-skip correction passes targeted validation. | Passed. |
| `JAVA_HOME=<Java 21> ./mvnw -q -DskipTests verify` | Build succeeds with repackage skipped because this delivery intentionally has no main class. | Exited 0. |
| Native review and pre-commit gate | Native review approves the correction and the gate allows commit. | Native review approved; pre-commit gate returned allow. |
| Durable commit inspection | Build & Maven Wrapper Foundation exists as a durable local commit. | Commit `bd21de3` (`build: bootstrap Spring Boot Maven foundation`) exists. |

## Decisions

- Confirmed: Build & Maven Wrapper Foundation intentionally has no main class, so it temporarily skips Spring Boot repackage; Runtime & PostgreSQL Foundation must enable repackage when `ShortLinkApplication` is introduced.
- Confirmed: validation, native review, pre-commit authorization, and local commit creation are complete.
- Confirmed: Build & Maven Wrapper Foundation is integrated into `main` at durable commit `bd21de3` and is no longer the active work unit.
- Confirmed: publication remains unavailable because no remote is configured.

## Risks

- The correction may hide packaging failure if Runtime & PostgreSQL Foundation does not remove the skip; that delivery's acceptance criteria explicitly own enablement.
- Historical OpenSpec checkbox state from this delivery must not be treated as current foundation status.
- The former Runtime & PostgreSQL Foundation integration risk is closed at `4d0f568`; final failure hardening also completed.
- Unavailable remote hosting blocks publication but does not affect the completed local integration.

## Progress

- Completed: R3-001 passed immutable targeted validation; Maven verification exited 0; native review approved the correction; the pre-commit gate returned allow; Build & Maven Wrapper Foundation was committed and integrated into `main` as `bd21de3` (`build: bootstrap Spring Boot Maven foundation`).
- Subsequent outcome: Runtime & PostgreSQL Foundation and final failure hardening completed; the full foundation is formally verified and archived in Engram. This delivery itself was not published as a remote PR.

## Next Action

Use [`CURRENT.md`](../../CURRENT.md) for current routing. This historical handoff has no remaining implementation action.
