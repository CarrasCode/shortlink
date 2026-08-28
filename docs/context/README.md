# ShortLink Context System

This system lets each task start in a fresh agent context without depending on conversation history. Durable direction stays in canonical repository documents; each fresh context receives references plus one bounded handoff.

## Source-Of-Truth Hierarchy

| Source | Owns | Does not own |
|---|---|---|
| Repository | Implemented code, configuration, migrations, tests, and executable evidence | Unimplemented intent |
| OpenSpec change | Approved scope, requirements, design decisions, tasks, and acceptance criteria for one change | General project history or unrelated features |
| [Product brief](../product/shortlink-product-brief.md) | Stable product direction, planned stack, architecture constraints, and decision gaps | Task progress or executable proof |
| [`CURRENT.md`](CURRENT.md) | Current repository state, current phase, and the next bounded sequence | Detailed evidence, requirements, or progress history |
| Task handoff | Work-unit scope, status, evidence, decisions, risks, rollback, and routing while active or after completion | Canonical requirements or narrative transcripts |
| Engram | Cross-session discoveries, decisions, and retrieval cues | Authority over current repository or OpenSpec evidence |
| Optional Obsidian notes | Personal learning material and conceptual links | Required build, implementation, or verification context |

When sources disagree, follow repository evidence first, then the relevant OpenSpec change. Repair `CURRENT.md` or a handoff that conflicts with higher authority. Treat Engram as a retrieval aid and verify its contents. Obsidian is optional and is never required to build or verify ShortLink.

## Canonical Paths And Ownership

Store each instantiated handoff at `docs/context/handoffs/<change-name>/<work-unit>.md`, using the OpenSpec change name and a concise kebab-case work-unit name. [`CURRENT.md`](CURRENT.md) points to one active handoff when work is active, or to the final delivery record and next sequence when a change is complete.

| Artifact | Owns |
|---|---|
| OpenSpec `tasks.md` | Global checklist for the change. |
| OpenSpec `apply-progress.md` | Cumulative SDD implementation evidence and routing, when created through the approved workflow. |
| Instantiated handoff | Work-unit detail and its bounded evidence, decisions, risks, rollback, status, and routing. |
| [`CURRENT.md`](CURRENT.md) | Only the current pointer, current phase, and next bounded sequence. |

Keep only a concise verdict and evidence revision in `CURRENT.md`; follow its links for detailed requirements and verification evidence.

Repository ownership is explicit: `backend/` contains the Maven build, wrapper, Spring Boot source, tests, and backend verification scripts. `frontend/` contains the Angular workspace, frontend verification tooling, and frontend-local runtime pin. Root Compose, environment examples, documentation, OpenSpec, and repository configuration remain cross-cutting assets.

## Start A Fresh Task Context

1. Open [`CURRENT.md`](CURRENT.md) and follow its current routing.
2. If a change is active, confirm the selected bounded task or reviewable delivery slice against its OpenSpec task list.
3. Create or refresh the canonical handoff from [TASK_HANDOFF_TEMPLATE.md](TASK_HANDOFF_TEMPLATE.md).
4. Give the fresh agent only the authorized repository location, `CURRENT.md`, the applicable handoff, and its canonical references. Include a worktree or branch only when the task explicitly permits one.
5. Read `AGENTS.md`, this guide, `CURRENT.md`, the handoff, referenced OpenSpec sections, and only the relevant source/test files.
6. Confirm repository state and unresolved decisions before editing. Never infer implementation from planned commands.

The minimal input package is:

- Authorized repository location and, only when explicitly permitted, its assigned worktree and branch.
- One objective with explicit scope and non-scope.
- Links to the relevant product brief sections and OpenSpec artifacts.
- Acceptance criteria and allowed verification commands.
- Known dependencies, decisions, risks, and prior evidence.
- One next action when continuing existing work.

Do not include the full product brief, raw conversation, unrelated specifications, or prior-agent reasoning.

## Persist Progress

- Commit implementation truth, tests, configuration, and durable documentation to the repository when the delivery workflow permits it.
- Update the active OpenSpec task state and decision artifacts through the approved lifecycle when scope or requirements change.
- Keep in-progress and completion evidence in the bounded handoff: exact commands, results, files, decisions, risks, and remaining work.
- Save non-obvious discoveries and durable decisions to Engram, then verify them against the repository when retrieved later.
- Record unknown business behavior as a decision gap. Do not turn an assumption into code.

## Synchronization Transaction

At task start and task closure, update context as one synchronization transaction:

1. Select or update the active pointer in [`CURRENT.md`](CURRENT.md).
2. Update the instantiated handoff with the active work-unit state.
3. Update OpenSpec `tasks.md` and `apply-progress.md` only through the approved workflow.
4. Verify that `CURRENT.md`, the handoff, and OpenSpec answer "what comes next?" coherently.
5. Verify that `CURRENT.md` contains no duplicated requirements, lineage, or evidence.

## Close And Hand Off

Before ending a task context:

- Recheck scope and acceptance criteria.
- Record every verification command and its exact result; distinguish not run, unavailable, failed, and passed.
- List files materially changed without pasting their contents.
- Record decisions, unresolved gaps, risks, and rollback boundary.
- Separate completed work from remaining work.
- Provide one concrete next action for the next fresh context.
- Replace stale progress in the handoff instead of appending a transcript.

## Current Roadmap And Status

| Sequence | Status | Canonical reference |
|---|---|---|
| Project/product direction | Documented | [Product brief](../product/shortlink-product-brief.md) |
| Backend foundation | Formally verified; archived in Engram | [Current pointer](CURRENT.md) |
| Build & Maven Wrapper Foundation (Delivery 1) | Integrated and verified; local lineage is retained in the handoff | [Build & Maven Wrapper Foundation handoff](handoffs/bootstrap-backend-foundation/build-maven-wrapper-foundation.md) |
| Runtime & PostgreSQL Foundation (Delivery 2) | Integrated and verified; local lineage is retained in the handoff | [Runtime & PostgreSQL Foundation handoff](handoffs/bootstrap-backend-foundation/runtime-postgresql-foundation.md) |
| Failure Hardening & Final Verification (Delivery 3) | Completed; PASS WITH WARNINGS | [Failure Hardening & Final Verification handoff](handoffs/bootstrap-backend-foundation/failure-hardening-final-verification.md) |
| URL creation and public redirect | Completed; PASS WITH WARNINGS; archived in Engram | [Current pointer](CURRENT.md) |
| Backend CI | Implemented for backend and root Compose verification | [Current pointer](CURRENT.md) |
| Angular foundation | Implemented under `frontend/` | [Current pointer](CURRENT.md) |
| Frontend CI | Implemented for Angular tests and production builds | [Current pointer](CURRENT.md) |
| Angular create-link journey | Completed; PASS WITH WARNINGS; archived in Engram | [Current pointer](CURRENT.md) |
| Full-stack browser E2E | Repository-owned Playwright journey implemented and CI-backed | [Current pointer](CURRENT.md) |
| Frontend verification scope | Focused tests, frontend CI, and full-stack E2E are accepted; coverage measurement is intentionally not planned | [Current evidence](../product/shortlink-product-brief.md#current-evidence) |
| VPS-only production gateway | Live on Contabo at application revision `f5266f4`; the 2026-08-26 reconciliation matched running frontend/backend images to the active manifest | [SSH production final delivery](handoffs/ssh-production-deployment/final-delivery.md) |
| Owner link management | Completed; PASS WITH WARNINGS; local lineage retained in its handoff | [Completed delivery handoff](handoffs/add-owner-link-management/final-delivery.md) |
| Custom aliases | Implemented in committed feature `2425117`; Angular compiler setup is committed in `58b5754`, and historical production-delivery evidence recorded 149/149 tests plus production build PASS | [Current pointer](CURRENT.md) |
| Link analytics | Application behavior and local Spring trusted-peer boundary completed; the active revision contains country analytics, but production enablement is not established and privacy/operations gates are not approved | [Analytics release-gates handoff](handoffs/add-link-analytics/privacy-operations-release-gates.md) |
| Differentiated link-creation rate limits | Completed across backend and Angular and included in the live production revision; no public GitHub publication claimed | [Final delivery handoff](handoffs/add-differentiated-link-creation-rate-limits/final-delivery.md) |
| Next bounded sequence | Deliver encrypted off-server PostgreSQL backups with automated retention and documented restore verification | [Current pointer](CURRENT.md) |
| Redis, Kafka, Mailpit, and OpenAPI | Add only with consuming behavior; not implemented | [Delivery sequence](../product/shortlink-product-brief.md#delivery-sequence) |
