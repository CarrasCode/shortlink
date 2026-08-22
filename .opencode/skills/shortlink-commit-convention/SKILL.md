---
name: shortlink-commit-convention
description: "Trigger: commit planning, preparation, review, or creation. Enforce ShortLink work-unit ownership and Conventional Commit scopes."
license: Apache-2.0
metadata:
  author: "ShortLink maintainers"
  version: "1.0"
---

## Activation Contract

Load this skill before planning, preparing, reviewing, or creating any ShortLink commit. Apply it to proposed messages and staged content.

## Hard Rules

- Use `type(scope): subject` Conventional Commits with lowercase kebab-case scopes.
- Use `backend-<module>` or `frontend-<module>` for module-owned work; use `backend` or `frontend` only when no honest module owns an area-wide change.
- Use `repo` only for truly repository-wide or cross-cutting work. Never invent a module to satisfy the pattern.
- Let the type describe the change and the scope describe ownership, including `docs`, `ci`, and `test` commits.
- Commit coherent behavior or workflow units, never file-type batches. Keep tests and relevant documentation with the behavior they verify or explain.
- Never add AI attribution, AI-generated metadata, or `Co-Authored-By` trailers.
- Before committing, verify every staged path belongs to the declared area/module. Stop and split the work unit when staged paths have mixed unrelated ownership.

## Decision Gates

| Ownership | Scope |
|---|---|
| One backend module | `backend-<module>` |
| One frontend module | `frontend-<module>` |
| Area-wide, no honest module | `backend` or `frontend` |
| Truly cross-cutting | `repo` |

## Execution Steps

1. Inspect the complete staged diff and `git diff --cached --name-only` path list.
2. Identify the work unit's outcome, application area, and honest owning module.
3. Split unrelated ownership before selecting a message.
4. Choose the Conventional Commit type, ownership scope, and concise imperative subject.
5. Re-run the staged path check and reject attribution trailers before commit creation.

Examples: `feat(backend-short-links): create short links`, `fix(backend-redirects): preserve query strings`, `docs(backend-short-links): document expiration behavior`, `ci(backend): verify Java 21 build`, `test(frontend-dashboard): show recent links`, `chore(repo): align repository tooling`.

## Output Contract

Return the proposed commit message, coherent work-unit purpose, staged paths reviewed, verification result, and any required split or blocker.

## References

- [`AGENTS.md`](../../../AGENTS.md)
- [`docs/context/README.md`](../../../docs/context/README.md)
