# Differentiated Link-Creation Rate Limits: Final Delivery

## Verdict

The differentiated link-creation rate-limit change is complete in local repository history and archived in Engram. It protects `POST /api/v1/links` across PostgreSQL, Spring, and both Angular creation surfaces. This record does not claim a public GitHub PR, push, deployment, or availability.

## Local Lineage

| Slice | Commit | Result |
|---|---|---|
| PR1 foundation | `9e40095 feat(backend-short-links): add rate-limit foundation` | Configuration, validation, Flyway migration, and PostgreSQL bucket schema |
| PR2 quota core | `5ac4ec7 feat(backend-short-links): add creation quota core` | Subject policy, HMAC keys, fixed-window decisions, atomic store, and cleanup |
| PR3 HTTP integration | `b7a623d feat(backend-short-links): enforce creation rate limits` | Trusted effective IP, enforcement ordering, generic `429`/`503`, and integration evidence |
| PR4 Angular UX | `e056450 feat(frontend): handle link creation rate limits` | Shared bounded cooldown and accessible behavior on both creation surfaces |

## Delivered Behavior

- Anonymous requests consume minute and day buckets keyed by HMAC-pseudonymous effective IP.
- Authenticated requests atomically consume owner UUID and effective-IP minute and day buckets. Every applicable bucket must have capacity.
- PostgreSQL is authoritative. Windows are fixed to UTC boundaries, concurrent consumption locks the complete requested bucket set, and exhausted multi-bucket attempts increment none of them.
- An allowed attempt commits quota consumption before alias authorization, destination validation, or link persistence. Later rejection does not refund the attempt.
- Internal client-IP metadata is accepted only from configured direct Caddy peers; otherwise the normalized immediate remote peer is used. Unresolvable effective identity and quota-storage failures fail closed.
- Exhaustion returns generic Problem Details with HTTP `429` and a bounded `Retry-After`. Rate-limit unavailability returns generic HTTP `503` without storage detail.
- Cleanup removes stale buckets in bounded batches independently of request handling.
- The public and dashboard Angular creation forms preserve entered values on `429`, render one generic accessible message, disable explicit submission only for a safe integer wait from 1 through 86,400 seconds, and never retry automatically.
- Missing, invalid, negative, zero, or oversized `Retry-After` values do not start a cooldown; explicit retry remains possible.

## Verification Evidence

| Scope | Result |
|---|---|
| PR3 focused Java 21 verification | PASS: 33/33 across trusted-IP, MockMvc, and PostgreSQL integration tests |
| PR3 build-output boundary | External Maven output used without worktree mutation because the in-repository `backend/target` has a pre-existing ownership issue |
| PR4 focused Angular verification after final Prettier normalization | PASS: 66/66 |
| Angular production build | PASS |
| Prettier check | PASS |
| Delivery `git diff --check` | PASS |
| This documentation transaction | Application tests and builds not rerun; structural Markdown readback and repository `git diff --check` are the allowed checks |

## Scope And Exclusions

- The unrelated uncommitted two-line change in `frontend/src/test-setup.ts` is not part of this delivery and remains untouched.
- Receipt-driven development was clone-locally off; ordinary repository policy applied.
- Asynchronous reputation review, provisional availability, later blocking, provider selection, provider quota, privacy, retention, and retry policy remain a separate future initiative.
- Redis and Kafka remain deferred until an approved consuming behavior requires them.
- Public GitHub PR creation, push, publication, deployment, DNS/TLS, and availability were not performed or claimed.

## Next Action

Define the separate asynchronous reputation initiative and resolve its provider, quota, ownership, privacy, retention, retry, and failure-semantics gates before selecting an adapter or infrastructure.
