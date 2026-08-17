# ShortLink Context System

This system lets each task start in a fresh agent context without depending on conversation history. Durable direction stays in canonical repository documents; each fresh context receives references plus one bounded handoff.

## Source-Of-Truth Hierarchy

| Source | Owns | Does not own |
|---|---|---|
| Repository | Implemented code, configuration, migrations, tests, and executable evidence | Unimplemented intent |
| OpenSpec change | Approved scope, requirements, design decisions, tasks, and acceptance criteria for one change | General project history or unrelated features |
| [Product brief](../product/shortlink-product-brief.md) | Stable product direction, planned stack, architecture constraints, and decision gaps | Task progress or executable proof |
| Task handoff | Bounded scope, current progress, evidence, risks, and next action | Canonical requirements or narrative transcripts |
| Engram | Cross-session discoveries, decisions, and retrieval cues | Authority over current repository or OpenSpec evidence |
| Optional Obsidian notes | Personal learning material and conceptual links | Required build, implementation, or verification context |

When sources disagree, follow repository evidence first, then the relevant OpenSpec change. Treat Engram as a retrieval aid and verify its contents. Obsidian is optional and is never required to build or verify ShortLink.

## Start A Fresh Task Context

1. Select one bounded task or reviewable PR slice from the active OpenSpec task list.
2. Create one handoff from [TASK_HANDOFF_TEMPLATE.md](TASK_HANDOFF_TEMPLATE.md).
3. Give the fresh agent only the repository/worktree location, task handoff, and its canonical references.
4. Read `AGENTS.md`, this guide, the handoff, referenced OpenSpec sections, and only the relevant source/test files.
5. Confirm repository state and unresolved decisions before editing. Never infer implementation from planned commands.

The minimal input package is:

- Assigned repository worktree and branch.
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
| Backend foundation | Active planning; implementation not present | [OpenSpec change](../../openspec/changes/bootstrap-backend-foundation/) |
| Foundation PR 1: build and wrapper | Planned | [Task plan](../../openspec/changes/bootstrap-backend-foundation/tasks.md) |
| Foundation PR 2: runtime, PostgreSQL, Flyway, health | Planned | [Task plan](../../openspec/changes/bootstrap-backend-foundation/tasks.md) |
| Foundation PR 3: failure hardening | Planned | [Task plan](../../openspec/changes/bootstrap-backend-foundation/tasks.md) |
| First business capability | Decision gap; requires its own OpenSpec change | [Product brief decisions](../product/shortlink-product-brief.md#unresolved-product-decisions) |
| Security, Redis, Kafka, Angular, OpenAPI, CI | Planned later; not implemented | [Delivery sequence](../product/shortlink-product-brief.md#delivery-sequence) |
