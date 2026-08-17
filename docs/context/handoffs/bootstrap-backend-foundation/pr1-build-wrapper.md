# Task Handoff: PR 1 Build And Wrapper

**Status:** Correction awaiting validation and native review closure; not complete or merged.

## Objective

Deliver the reproducible Java 21/Maven build and wrapper boundary for the backend foundation, with the temporary Spring Boot repackage skip validated until PR 2 introduces the application main class.

## Scope

- In scope: OpenSpec tasks 2.1-2.2, wrapper boundary evidence, and validation/review closure of the bounded repackage correction.
- Non-scope: application runtime, datasource, Flyway, Compose, Actuator behavior, business URL behavior, auth/JWT, Redis, Kafka, Angular, and PR 3 failure hardening.
- Rollback boundary: `pom.xml`, `.mvn/`, `mvnw`, `mvnw.cmd`, and PR 1 wrapper-boundary evidence; remove no later-slice files.

## Dependencies

- Start state: branch `chore/bootstrap-build-wrapper` in its assigned isolated worktree, based on the committed `main` baseline.
- Blockers: the bounded correction still requires functional validation and an allow or terminal native-review result before any authorized commit; no remote is configured.

## Canonical References

- Agent contract: [`AGENTS.md`](../../../../AGENTS.md)
- Context pointer: [`docs/context/CURRENT.md`](../../CURRENT.md)
- Product direction: [`Delivery Sequence`](../../../product/shortlink-product-brief.md#delivery-sequence) and [`Foundation Non-Goals`](../../../product/shortlink-product-brief.md#foundation-non-goals)
- OpenSpec proposal: [`Intent`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#intent), [`Scope`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#scope), and [`Success Criteria`](../../../../openspec/changes/bootstrap-backend-foundation/proposal.md#success-criteria)
- OpenSpec specification: [`Executable Java and Maven foundation`](../../../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md#requirement-executable-java-and-maven-foundation)
- OpenSpec design: [`Boot/build boundary`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#architecture-decisions) and [`Maven Wrapper`](../../../../openspec/changes/bootstrap-backend-foundation/design.md#process-and-shell-boundary-controls)
- OpenSpec tasks: [`Phase 2: PR 1 - Build and wrapper`](../../../../openspec/changes/bootstrap-backend-foundation/tasks.md#phase-2-pr-1-build-and-wrapper)

## Acceptance Criteria

- [ ] `pom.xml` targets Java 21 and Spring Boot 3.5.9; the official wrapper pins Maven 3.9.11 and runs from the checkout root.
- [ ] Only `mvnw` is executable among the PR 1 build/wrapper files, and required wrapper failure probes fail clearly without executing data paths.
- [ ] Spring Boot repackage is explicitly skipped only for PR 1 and is assigned to PR 2 for enablement when `ShortLinkApplication` exists.
- [ ] The correction is functionally validated and native review reaches an allow or terminal result.
- [ ] No out-of-scope behavior or undocumented product decision is introduced.

## Expected Files

| Path | Intended action and responsibility |
|---|---|
| `pom.xml` | Create the pinned build; temporarily skip Spring Boot repackage for this no-main-class slice. |
| `.mvn/wrapper/maven-wrapper.properties` | Pin the Maven distribution. |
| `.mvn/wrapper/maven-wrapper.jar` | Provide the official wrapper binary. |
| `mvnw`, `mvnw.cmd` | Provide Unix and Windows wrapper launchers; only `mvnw` is executable. |
| `scripts/red-wrapper-boundary.sh` | Capture wrapper mode and failure-boundary checks. |

## Verification Evidence

| Command or inspection | Expected result | Actual result/status |
|---|---|---|
| `./mvnw -version` | Java 21 and Maven 3.9.11 are reported through the wrapper. | Prior PR 1 evidence exists outside this documentation worktree; refresh during correction validation. |
| `./mvnw verify` | Build succeeds with repackage skipped because PR 1 intentionally has no main class. | Not run after the bounded correction; MUST NOT be reported as passing. |
| Native review continuation | Review reaches an allow or terminal result with the correction assessed. | Open; R3-001 correction has not been finalized. |

## Decisions

- Confirmed: PR 1 intentionally has no main class, so it temporarily skips Spring Boot repackage; PR 2 must enable repackage when `ShortLinkApplication` is introduced.
- Confirmed: publication is unavailable because no remote is configured.
- Gaps: commit authorization depends on successful correction validation and native-review closure.

## Risks

- The correction may hide packaging failure if PR 2 does not remove the skip; PR 2 acceptance explicitly owns enablement.
- Baseline OpenSpec checkboxes in this documentation branch predate active primary-worktree progress; do not rewrite or treat them as current status.
- Unavailable remote hosting blocks publication but not local validation or an authorized local commit.

## Progress

- Completed: PR 1 build/wrapper implementation exists in the isolated implementation worktree; native review identified R3-001 and a bounded 10-line repackage-skip correction plus evidence adjustment was applied.
- Remaining: functionally validate the correction, close native review, and commit only if authorized; PR 2 and PR 3 remain blocked on parent integration.

## Next Action

Validate the bounded PR 1 repackage-skip correction, continue native review to an allow or terminal result, then commit PR 1 if authorized.
