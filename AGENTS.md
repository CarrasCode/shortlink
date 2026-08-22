# ShortLink Agent Contract

ShortLink is a Bitly-style URL shortener intended to demonstrate production-minded Java backend competence. Work from repository evidence, not prior conversation or assumed implementation state.

## Sources of Truth

Use this order when sources differ:

1. Repository code, configuration, migrations, and executable verification evidence.
2. The active OpenSpec change for task-specific requirements, design, and acceptance criteria.
3. The [product brief](docs/product/shortlink-product-brief.md) for stable product direction and architecture constraints.
4. The [context guide](docs/context/README.md), [current pointer](docs/context/CURRENT.md), and active instantiated handoff for workflow and bounded progress.
5. Engram memory for cross-session discovery only; verify it against repository truth.

Unknown business rules are decision gaps. Record them in the relevant OpenSpec change or handoff instead of inventing behavior.

## Required Reading

A fresh agent works on one bounded task or PR slice and reads only the relevant artifacts:

1. This file.
2. [Context system](docs/context/README.md).
3. [Current work pointer](docs/context/CURRENT.md).
4. The active instantiated handoff named there, or the linked final delivery record when no change is active.
5. The product brief sections referenced by that handoff.
6. The relevant active OpenSpec proposal, specification, design, and tasks.
7. Only the source and test files needed for the bounded task.

Do not copy the complete project brief or a conversation transcript into task prompts.

## Architecture

- Build a modular monolith organized by business feature, using domain, application, and infrastructure boundaries where each feature needs them.
- Do not create global controller, service, or repository buckets.
- Keep PostgreSQL as the source of truth.
- Keep backend build, source, and backend verification assets under `backend/`; keep Compose and cross-cutting orchestration at the repository root.
- Introduce Redis, Kafka, JWT/security, Angular, and business capabilities only through explicit later changes; do not add premature placeholders.
- Keep each delivery slice reviewable and independently verifiable. The active foundation plan uses chained delivery slices to respect the 400-line review budget.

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

Canonical backend and root orchestration commands are:

```bash
(cd backend && ./mvnw test)
(cd backend && ./mvnw verify)
docker compose config --quiet
docker compose up -d --wait postgres
```

Use Java 21 for backend commands. Do not report any command as passing in a task unless that task permits it and it was executed successfully.

## Commit Convention Skill

- Before planning, preparing, reviewing, or creating any commit, load and follow [`.opencode/skills/shortlink-commit-convention/SKILL.md`](.opencode/skills/shortlink-commit-convention/SKILL.md).
- This project-local skill is the source of truth for commit work-unit boundaries, Conventional Commit types and ownership scopes, staged-path checks, and attribution restrictions.

## Task Isolation And Handoff

- Work in the assigned branch/worktree and one bounded task or PR slice at a time.
- Do not modify unrelated work or broaden scope to resolve an undocumented product decision.
- Persist durable requirements in OpenSpec or canonical documentation, implementation truth in the repository, and bounded progress in a task handoff.
- Close each task with exact verification commands and results, decisions and gaps, risks, completed and remaining work, and one concrete next action.
- Start the next context from repository references plus that single bounded handoff.
