# Task Handoff: Owner Link Management Final Delivery

**Status:** Completed, independently verified, and archived in Engram at #4274.

## Objective

Deliver authenticated owner inventory, a minimal verified-email profile, and reversible link lifecycle management without changing anonymous creation, public redirects, or ownership of historical links.

## Scope

- In scope: owner-scoped `active`, `expired`, and `all` listing; signed keyset pagination; `/api/v1/me`; logical deletion; restoration within 30 days; accessible Angular dashboard; security, persistence, and full-stack acceptance evidence.
- Non-scope: claiming historical links, destination editing, custom aliases or expiry, analytics, administration, production deployment, Redis, Kafka, OpenAPI, and production email.
- Rollback boundary: local commits `035b950`, `4a778b1`, `76559f2`, `a7e41e4`, and `6b97f21` form the completed owner-management chain.

## Dependencies

- Start state: completed identity, cookie authentication, ownership assignment, and Angular authentication through `ff7b89f`.
- Blockers: none for the completed local change. Publication remains absent because no push or PR was requested.

## Canonical References

- Agent contract: [`AGENTS.md`](../../../../AGENTS.md)
- Context guide: [`docs/context/README.md`](../../README.md)
- Product direction: [`Current Evidence`](../../../product/shortlink-product-brief.md#current-evidence) and [`Delivery Sequence`](../../../product/shortlink-product-brief.md#delivery-sequence)
- Engram change artifacts: proposal #4207, specification #4209, design #4210, tasks #4211, apply evidence #4216, final verification #4227, and archive #4274
- Relevant implementation evidence: `backend/src/main/resources/db/migration/V4__add_link_lifecycle.sql`, `backend/src/test/java/com/shortlink/url/OwnerLinkManagementPersistenceIT.java`, `backend/src/test/java/com/shortlink/url/OwnershipPersistenceIT.java`, `frontend/src/app/features/owner-links/`, and `frontend/e2e/owner-management.spec.ts`

## Acceptance Criteria

- [x] Owners can list only their links with stable filtering and signed keyset pagination; cursor tampering, owner/filter/limit rebinding, and stale anchors fail or continue as specified.
- [x] Delete and restore are idempotent where specified, isolated by owner, race-safe, and constrained by a database-enforced 30-day restore window.
- [x] Historical links remain unowned and non-administrable; cross-owner and absent resources use non-disclosing `404` behavior.
- [x] Public active, deleted, expired, and restored outcomes remain `302`, `404`, `410`, and `302` respectively.
- [x] Cookie-authenticated mutations require CSRF protection, and the Angular journey remains accessible and stores no tokens in browser storage.
- [x] All 15 tasks, 6 requirements, and 6 scenarios have passing evidence with no blockers or CRITICAL findings.

## Verification Evidence

All results below were recorded by final independent verification #4227 under Temurin Java 21.0.12.1+1 and Node 24.19.0. They were not rerun for this documentation update.

| Command or inspection | Actual result |
|---|---|
| `(cd backend && ./mvnw test)` | Passed, 33/33. |
| `(cd backend && ./mvnw -Dtest='OwnerLinkManagementPersistenceIT,OwnershipPersistenceIT,ShortLinkPersistenceIT' test)` | Passed, 14/14 explicit integration tests. |
| `OwnerLinkCursorCodecTest#rejectsTamperingVersionMalformedAndBindingChanges`, repeated 30 times | Passed, 30/30. |
| `(cd backend && ./mvnw verify)` | Passed, 33/33. |
| `(cd frontend && npm test -- --watch=false)` | Passed, 63/63 in 10 files. |
| `(cd frontend && npm run build)` | Passed. |
| `frontend/e2e/run.sh owner-management.spec.ts auth.spec.ts create-link.spec.ts` | Passed, 5/5. The harness now anchors Playwright to `frontend/`. |
| `docker compose config --quiet` | Passed. |
| Candidate secret scan | Passed, 0 matches across 7 candidate paths. |
| Harness cleanup | Passed; no ShortLink E2E containers, volumes, networks, or processes remained. Unrelated containers were preserved. |
| `git diff --check` | Passed during final verification. |

Evidence revision: `sha256:2c320470e0f51973c0ef31c112ac92a82c0799e73a7379a50243b1c956f2b7e2`.

## Decisions

- Confirmed: PostgreSQL remains authoritative for lifecycle state and enforces the paired timestamps and restore deadline at commit time.
- Confirmed: pagination is ordered by `(created_at DESC, id DESC)` and cursors are signed and bound to owner, filter, and limit. A deleted anchor remains usable because the keyset tuple, not anchor-row existence, defines continuation.
- Confirmed: historical `owner_id IS NULL` links remain unclaimable and invisible to owner management.
- Confirmed: owner mismatch and missing resources share `404`; deleted public links also return `404` to avoid disclosing prior existence.
- Confirmed: Playwright must execute with `frontend/` as its working boundary so `frontend/playwright.config.ts` controls discovery and server orchestration.
- Gap: explicit integration-test discovery and coverage tooling remain separate quality decisions.

## Risks

- Maven Surefire excludes `*IT` by default; the explicit integration command remains a required companion gate until a separate build change addresses discovery.
- Existing non-fatal Mockito/Hikari and npm warnings remain; this change did not claim to remove them.
- No coverage tooling or threshold is configured, so no coverage percentage is claimed.
- The commits are local only; no push, remote PR, deployment, or public availability is claimed.

## Progress

- Completed: five local delivery slices, all acceptance evidence, final reconciliation, and Engram archive #4274.
- Remaining: none within `add-owner-link-management`.

## Next Action

Start a separate bounded change for custom aliases only after defining the routing and topology impact of moving beyond fixed eight-character root codes. Do not reopen this completed owner-management change.
