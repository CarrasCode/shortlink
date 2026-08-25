# ShortLink Agent Contract

ShortLink is a Bitly-style URL shortener intended to demonstrate production-minded Java backend competence. Work from repository evidence, not prior conversation or assumed implementation state.

## Sources of Truth

Use this order when sources differ:

1. Repository code, configuration, migrations, and executable verification evidence.
2. The current SDD artifacts in the artifact store selected for the change. ShortLink currently uses Engram for proposals, specifications, designs, tasks, and progress. Content under `openspec/` is historical evidence when applicable, not active configuration that must stay synchronized.
3. The [product brief](docs/product/shortlink-product-brief.md) for stable product direction and architecture constraints.
4. The [context guide](docs/context/README.md), [current pointer](docs/context/CURRENT.md), and active instantiated handoff for workflow and bounded progress.
5. Engram memory outside the current SDD artifact set is for cross-session discovery only; verify it against repository truth.

Unknown business rules are decision gaps. Record them in the current SDD artifacts or handoff instead of inventing behavior.

## Required Reading

A fresh agent works on one bounded task or PR slice and reads only the relevant artifacts:

1. This file.
2. [Context system](docs/context/README.md).
3. [Current work pointer](docs/context/CURRENT.md).
4. The active instantiated handoff named there, or the linked final delivery record when no change is active. In the latter case, follow the closure and do not implement an undefined next initiative.
5. The product brief sections referenced by that handoff.
6. The relevant SDD proposal, specification, design, tasks, and progress from Engram. Consult OpenSpec only as historical evidence when the handoff links it or it otherwise applies.
7. Only the source and test files needed for the bounded task.

Do not copy the complete project brief or a conversation transcript into task prompts.

## Architecture

- Build a modular monolith organized by business feature, using domain, application, and infrastructure boundaries where each feature needs them.
- Do not create global controller, service, or repository buckets.
- Keep PostgreSQL as the source of truth.
- Keep backend build, source, and backend verification assets under `backend/`; keep Angular source, build, verification, and tooling under `frontend/`; keep local Compose and cross-cutting orchestration at the repository root; keep production assets under `deploy/`; keep bounded test harnesses under `harness/`.
- Treat the Angular frontend and JWT-based security as existing capabilities. Keep Redis, Kafka, and OpenAPI deferred; do not add premature placeholders.
- Introduce new dependencies or infrastructure only through explicit, bounded changes that include consuming behavior.
- Keep each delivery slice reviewable and independently verifiable. Use chained slices or PRs when needed to respect the 400-line review budget.

## Quality And Security

- Preserve requirements with executable tests when a test runner exists; do not claim unexecuted or unavailable checks pass.
- Keep migrations deterministic and versioned. Never change an applied migration without an explicit migration decision.
- Use environment-driven configuration and commit no real credentials, tokens, or private endpoints.
- Validate untrusted input at system boundaries and avoid exposing secrets in errors or health details.
- Keep generated files, build output, local environment files, and machine-specific paths out of source control.

## Commands

The always-safe repository structural check is:

```bash
git diff --check
```

Canonical backend, frontend, and root orchestration commands are:

```bash
(cd backend && ./mvnw test)
(cd backend && ./mvnw verify)
(cd frontend && npm ci)
(cd frontend && npm test -- --watch=false)
(cd frontend && npm run build)
docker compose config --quiet
docker compose up -d --wait postgres
```

Use Java 21 for backend commands and the Node.js version declared in `frontend/.node-version` for frontend commands. Do not report any command as passing in a task unless that task permits it and it was executed successfully.

## Commit Convention Skill

- Before planning, preparing, reviewing, or creating any commit, load and follow [`.opencode/skills/shortlink-commit-convention/SKILL.md`](.opencode/skills/shortlink-commit-convention/SKILL.md).
- This project-local skill is the source of truth for commit work-unit boundaries, Conventional Commit types and ownership scopes, staged-path checks, and attribution restrictions.

## Task Isolation And Handoff

- Work in the assigned branch/worktree and one bounded task or PR slice at a time.
- Do not modify unrelated work or broaden scope to resolve an undocumented product decision.
- Persist durable requirements in the active SDD artifact store, currently Engram, or canonical documentation; keep implementation truth in the repository and bounded progress in a task handoff.
- Close each task with exact verification commands and results, decisions and gaps, risks, completed and remaining work, and one concrete next action.
- Start the next context from repository references plus that single bounded handoff.
