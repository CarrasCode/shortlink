# Task Handoff: Custom Aliases Final Delivery

**Status:** Completed, verified, and committed locally. RDD was disabled clone-locally; no receipt review or approval was performed.

## Objective

Deliver custom aliases for verified owners without changing anonymous creation or exact eight-character root-code redirects.

## Scope

- In scope: verified-owner-only alias creation; `/r/{alias}` resolution; 3-32 character ASCII grammar; case-insensitive canonical identity; immutable reservations and tombstones; alias-aware owner inventory and lifecycle actions; backend, frontend, persistence, and browser evidence.
- Non-scope: anonymous alias creation, alias changes or reuse, destination editing, custom expiry, analytics, administration, production infrastructure or deployment, Redis, Kafka, OpenAPI, and production email.
- Rollback boundary: local commits `d0b1b5d`, `8d2c69b`, and `4284da5` form the complete custom-alias chain on parent `b488ada`.

## Dependencies

- Start state: clean `b488ada`, which records completed owner management. The discarded prior candidate was not reused and is not part of history.
- Blockers: none within the completed local capability. Publication is unavailable because no Git remote is configured.

## Canonical References

- Agent contract: [`AGENTS.md`](../../../../AGENTS.md)
- Context guide: [`docs/context/README.md`](../../README.md)
- Product direction: [`Current Evidence`](../../../product/shortlink-product-brief.md#current-evidence) and [`Delivery Sequence`](../../../product/shortlink-product-brief.md#delivery-sequence)
- Approved topology: [`Single-Origin CloudFront Gateway`](../../../architecture/single-origin-cloudfront-gateway.md)
- Relevant implementation evidence: `backend/src/main/resources/db/migration/V5__add_custom_aliases.sql`, `backend/src/main/java/com/shortlink/url/application/AliasPolicy.java`, `backend/src/main/java/com/shortlink/url/infrastructure/http/UrlController.java`, `backend/src/test/java/com/shortlink/url/AliasPersistenceIT.java`, `frontend/src/app/features/create-link/`, `frontend/src/app/features/owner-links/`, and `frontend/e2e/owner-management.spec.ts`

## Acceptance Criteria

- [x] Only authenticated verified owners can request a custom alias; anonymous creation remains compatible when no alias is supplied.
- [x] Aliases use 3-32 ASCII letters, digits, or hyphens, start and end with a letter or digit, preserve display case, and resolve case-insensitively at `/r/{alias}`.
- [x] Alias and generated-code canonical forms cannot collide, and a reserved alias cannot be changed or reused after deletion.
- [x] Owner inventory displays alias-aware public URLs and preserves owner isolation through delete and restore lifecycle actions.
- [x] Exact eight-character root-code redirects remain unchanged, while malformed and unknown alias paths fail without disclosing prior existence.

## Verification Evidence

These results were recorded for the implementation delivery and were not rerun for this documentation update. Backend commands used the project Java 21 JDK. Frontend commands used Node 24.19.0 through fnm because system Node 24.13.0 is below Angular's requirement.

| Command or inspection | Actual result |
|---|---|
| `(cd backend && ./mvnw verify)` | Passed, 41/41. |
| `(cd backend && ./mvnw -Dtest='*IT' test)` | Passed, 29/29 explicit integration tests. |
| `(cd frontend && fnm exec --using v24.19.0 npm test -- --watch=false)` | Passed, 72/72. |
| `(cd frontend && fnm exec --using v24.19.0 npm run build)` | Production build passed. |
| `SHORTLINK_CURSOR_SECRET=<process-local> frontend/e2e/run.sh create-link.spec.ts owner-management.spec.ts` | Passed, 2/2 selected journeys. Covered anonymous compatibility, verified-owner alias creation, case-insensitive resolution, dashboard display, delete/restore lifecycle, and owner isolation. |
| `docker compose config --quiet` | Passed. |
| `git diff --check` | Passed. |

No credential was committed. The E2E cursor secret existed only in the verification process environment.

## Decisions

- Confirmed: aliases require an authenticated verified owner, while anonymous generated-code creation remains available.
- Confirmed: the submitted display form is preserved, but uniqueness and resolution use lowercase canonical identity across aliases and generated codes.
- Confirmed: PostgreSQL reservations and alias tombstones are immutable; deletion and expiry do not release an identifier.
- Confirmed: `/r/{alias}` isolates variable-length aliases from exact eight-character root-code routing and `/app/**` Angular routes.
- Confirmed: the approved CloudFront topology adds an ordered `/r/*` VPS behavior before root-code and static fallback behavior; no infrastructure was deployed.

## Risks

- Maven Surefire does not include `*IT` tests in the default test selection, so the explicit integration command remains a separate gate.
- System Node 24.13.0 is below the current Angular requirement; use the repository-pinned Node 24.19.0 through fnm.
- Full-stack E2E requires a process-local `SHORTLINK_CURSOR_SECRET`; committing or reusing a real credential is prohibited.
- RDD was disabled clone-locally. No receipt review, independent approval, push, remote PR, deployment, or public availability is claimed.

## Progress

- Completed: backend alias policy, canonical persistence and tombstones, alias resolution, Angular creation, owner inventory and lifecycle display, selected full-stack journeys, and the three local commits.
- Remaining: analytics/statistics, administration/roles, and production infrastructure/deployment are separate roadmap work.

## Exact Commits

| Commit | Work unit |
|---|---|
| `d0b1b5d2d0f401f58b3eb922f2904fe168fe1ab8` | `feat(backend-url): add verified-owner custom aliases` |
| `8d2c69b0456a11eebb53a3d9bf9b98316733cc36` | `feat(frontend-create-link): support custom alias creation` |
| `4284da5f7477ada216c3cf1cc93244ba1486510b` | `feat(frontend-owner-links): show alias lifecycle` |

The commits are local on `main`. No Git remote is configured, so no push or remote PR exists.

## Next Action

Define the analytics/statistics product boundary, including event scope, owner visibility, privacy, retention, consent, and deletion semantics, before implementation.
