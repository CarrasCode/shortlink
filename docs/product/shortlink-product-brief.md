# ShortLink Product And Technical Brief

This document is the canonical summary of confirmed project direction reconstructed from repository planning evidence and approved product direction. It is not a verbatim copy of an originating prompt. The completed backend foundation boundary is recorded in the [backend foundation OpenSpec change](../../openspec/changes/bootstrap-backend-foundation/proposal.md); later completed verticals retain detailed local evidence in their bounded handoffs and verification records.

## Confirmed Goals

- Build ShortLink, a Bitly-style URL shortener.
- Demonstrate real Java backend competence through production-minded architecture, persistence, security, integration, testing, and delivery practices.
- Prefer reviewable vertical progress over premature infrastructure or broad scaffolding.
- Preserve requirements in repository artifacts so a fresh agent context does not depend on conversation history.

## Current Evidence

The repository contains a verified backend foundation under `backend/`: Java 21, Spring Boot 3.5.9, Maven Wrapper 3.9.11, PostgreSQL persistence through Flyway, database-backed Actuator readiness, and Compose/Testcontainers verification. Backend and frontend GitHub Actions CI are implemented. The completed backend vertical provides anonymous URL creation at `POST /api/v1/links` and public redirect resolution at `GET /{code}` with PostgreSQL as the source of truth. Anonymous and omitted expiration selections use the configured lifetime; verified owners can choose 1, 7, 30, or 90 days, or no expiry. Expired redirects return `410`.

The completed Angular vertical provides the root create-link journey with trimmed submission, duplicate-request protection, safe error mapping, current-origin result construction, copy feedback and fallback, responsive accessible completion states, a relative API call, and a development proxy to the backend. Focused frontend tests run with the production build in frontend CI. Repository-owned Playwright evidence exercises the full stack in a real browser and runs in dedicated CI.

Link creation now has differentiated, fail-closed abuse protection. Anonymous requests consume effective-IP quotas; authenticated requests atomically consume both owner UUID and effective-IP quotas. HMAC-pseudonymous IP keys and fixed UTC windows are stored in PostgreSQL. The Angular public and dashboard creation surfaces preserve inputs after `429`, announce one generic accessible message, honor only safe `Retry-After` values from 1 through 86,400 seconds, and never retry automatically.

## Reconciliation ledger (2026-08-26)

This ledger is ordered by repository code and executable evidence, active task artifacts, this brief, context/handoffs, Obsidian, and Engram discovery. Retained delivery results are dated evidence; this documentation transaction does not rerun application tests or builds.

| Initiative | Status | Completion criteria | Evidence/reference | Priority score | Decision gate |
|---|---|---|---|---:|---|
| Anonymous creation and public redirect | implemented | PostgreSQL-backed creation and redirect preserve the documented contracts | Current repository implementation and archived vertical evidence | 8.8 | None for the delivered boundary |
| Identity, owner management, and analytics | implemented | Authenticated ownership, lifecycle actions, and privacy-minimized observations remain within their verified boundaries | Current repository implementation; existing bounded handoffs | 8.2 | Production privacy and operations gates remain separate |
| Custom alias suggestions | implemented | Conflict-only suggestions preserve destination, explicit retry, no auto-submit, and focus behavior | Committed feature `2425117`; compiler setup commit `58b5754`; Node `v24.19.0` production-delivery evidence: 149/149 tests and production build PASS | 6.8 | None for the delivered boundary |
| Differentiated link-creation rate limits | implemented | Enforce anonymous effective-IP and authenticated owner UUID plus effective-IP quotas with private keys, atomic fixed-window consumption, fail-closed errors, and bounded client cooldown | Local commits `9e40095`, `5ac4ec7`, `b7a623d`, and `e056450`; final delivery handoff | 9.1 | None for the delivered local boundary |
| Destination reputation review | implemented and enforcing | Review destinations through Google Web Risk and block matched links when production mode is `enforce` | Current repository implementation; production final-delivery evidence | 8.4 | Monitoring and alerting remain pending |
| Redis/Kafka durability | future | Add only through an approved consuming behavior and independently verified deployment gates | Architecture direction; not current application evidence | 5.4 | Explicit capability and operational evidence |

Priority scores use product value (30%), security/operations (25%), dependencies (20%), inverse effort (10%), and portfolio value (15%). Differentiated creation limits and destination reputation review are delivered.

The backend provides normalized unique email registration, mandatory verification and resend, recovery/reset, verified login, JWT access and refresh tokens in HttpOnly cookies, CSRF protection, refresh rotation and reuse detection, global logout/recovery revocation, PostgreSQL-backed abuse controls, and generic Problem Details with `traceId`. Anonymous creation is preserved; authenticated creation stores the owner UUID, historical links remain unowned and unclaimable, and public redirects remain anonymous.

Creation quotas use PostgreSQL fixed UTC minute and day windows. Anonymous requests consume effective-IP buckets; authenticated requests consume owner UUID and effective-IP buckets together. Internal client-IP metadata is accepted only from configured direct Caddy peers; otherwise the normalized immediate remote peer is the effective IP. Effective IPs are HMAC-pseudonymized before becoming bucket keys. An allowed attempt commits its quota consumption before alias authorization, destination validation, or link persistence; if any applicable bucket is exhausted, none is incremented. Rate-limit storage or effective-IP resolution failure returns a generic `503`. Exhaustion returns a generic `429` with a bounded `Retry-After`, and cleanup deletes only bounded batches of stale buckets.

Angular now provides registration, login, manual verification token entry, resend, recovery, manual reset token entry, session bootstrap, cross-tab session synchronization, security/revocation transition, bounded confirmed or degraded logout, and an authenticated owner dashboard. The browser-visible session remains binary, `anonymous | active`; `/api/v1/me` supplies only the verified email needed by the dashboard. Verified owners can optionally create aliases of 3-32 ASCII letters, digits, or hyphens, starting and ending with a letter or digit, and choose an immutable expiration of 1, 7, 30, or 90 days, or no expiry. Alias identity is case-insensitive while the submitted display form is preserved. Aliases resolve at `/r/{alias}`, appear in owner inventory, and follow the existing delete, restore, and expiry lifecycle. They cannot be changed or reused after reservation. Access and refresh cookies remain HttpOnly, XSRF protects mutations, and JWTs and tokens are not persisted in browser storage. Anonymous creation and exact eight-character root-code redirects remain intact. Full-stack Playwright uses ephemeral JWT keys and isolated test email-log delivery. Production delivery uses the provider-neutral Spring Mail adapter while preserving manual token entry; the intended SMTP configuration is Resend, but the 2026-08-26 reconciliation did not inspect protected SMTP values or establish the active provider. No coverage tooling or percentage threshold is configured.

The initial VPS-only topology is deployed on Contabo. A read-only reconciliation on 2026-08-26 established application revision `f5266f4bdeb0dc813db9dffbd1a78203a730d68e` as active and `d4574c5f077c5425aea826b70af46a0a0f65506d` as the retained previous release. Existing Dockerized Caddy is the sole public listener and routes ShortLink through `shortlink-edge`. CloudFront, private S3 frontend hosting, and Route 53 remain deferred scale options.

Link analytics is implemented for verified owners. It counts observed active `302` responses, not destination visits, and excludes unowned links and all non-`302` outcomes. One aggregate history is shared by a generated code and its alias. Owners receive daily UTC detail for the retained twelve-month window and a cumulative lifetime total, including retained inactive histories. Country output uses `Other` for named-country totals below five and explicit `Unknown`; bot output is binary (`BOT_IDENTIFIED` or `NOT_IDENTIFIED_AS_BOT`) and does not infer human activity. IP and User-Agent are transient; raw metadata, cookies, cross-request identifiers, and third-party IP sharing are prohibited. The asynchronous path is at-most-once: drops and write failures may lose analytics but never change the public redirect.

The local Spring trusted-peer primitive accepts one normalized IPv4 or IPv6 client IP only from configured direct Caddy peers and fails closed for untrusted peers and malformed, hostname, multi-hop, or zone-scoped values. Focused tests passed 19/19; full `test` and `verify` passed 69/69. The final isolated Caddy-to-Spring harness passed 8/8 scenarios; cleanup left no resources, and its fixture is absent from the production JAR. In that local evidence, country resolution was disabled and returned `Unknown`/`ZZ` without GeoIP.

The original production delivery activated `30eb965`. Its recorded evidence was Java 21 backend verification at 120/120, Node `24.19.0` frontend tests at 149/149, and passing production build, runtime contract, SSH workflow, exact local Docker builds, remote activation, public TLS, `/`, and `/health` checks. Those tests and public checks were not rerun during the 2026-08-26 reconciliation. That read-only check established the newer active revision and matched its running frontend/backend image IDs to the active manifest.

## Planned Technology

| Area | Planned technology | Current status |
|---|---|---|
| Runtime and build | Java 21, Spring Boot 3.5.9, Maven Wrapper 3.9.11 | Foundation implemented and verified |
| Backend libraries | Spring Boot, Actuator, Spring Web, Data JPA, Validation, and Security | URL, identity, authentication, and ownership dependencies implemented |
| Persistence | PostgreSQL 16, Flyway | URL, alias reservation, identity, ownership, refresh-token, and fixed-window creation-quota persistence implemented and verified |
| Cache and messaging | Redis, Kafka | Planned after the foundation; not implemented |
| Authentication | JWT with Spring Security | Backend identity, cookie-based access/refresh lifecycle, CSRF, revocation, abuse controls, and the Angular authentication journey implemented and verified |
| Client | Angular | Foundation, anonymous generated-link creation, verified-owner alias creation, binary-session authentication, minimal verified-email profile, alias-aware owner dashboard, and bounded shared creation cooldown implemented and verified |
| Local environment | Docker Compose | PostgreSQL 16 service and readiness implemented and verified |
| API contract | OpenAPI | Planned; not implemented |
| Testing | JUnit 5, Mockito, Testcontainers, ArchUnit, Vitest, Playwright | Backend verification, focused frontend tests, and repository-owned full-stack browser E2E cover custom aliases and owner analytics; no coverage tooling or threshold is configured |
| Delivery | GitHub Actions | Backend, frontend, and full-stack E2E CI implemented |
| Production topology | VPS-only behind existing shared Caddy on `shortlink-edge`; PostgreSQL remains authoritative | Live on Contabo at application revision `f5266f4`; application-only rollback retains `d4574c5` |

Exact dependency versions and executable contracts belong in the relevant OpenSpec design and build files, not in this durable brief.

## Planned Capabilities

- URL creation and public redirect are implemented core product capabilities.
- Persistent link data uses PostgreSQL as the source of truth.
- Backend identity, authentication, authorization, and ownership assignment for newly created links are implemented. Historical links remain unowned and unclaimable.
- The Angular anonymous create-link, authentication, and owner-management journeys are implemented. The profile boundary exposes only verified email; broader account/profile editing remains planned.
- Owner-scoped listing uses signed keyset cursors and supports reversible logical deletion with a database-enforced 30-day restore window. Historical links remain unowned and non-administrable.
- Verified owners can create immutable custom aliases at `/r/{alias}`. Alias canonical identity is case-insensitive, reservations are never reused, and owner inventory and lifecycle actions expose the preserved display form.
- Destination editing, lifecycle policies beyond immutable creation-time expiry and the current restore window, administration/roles, caching, messaging, integrations, and API documentation remain planned capability areas. Resend is the intended SMTP configuration (`smtp.resend.com`, port `587`, username `resend`, and an API key as the protected password). The 2026-08-26 reconciliation did not establish the active production SMTP provider. Credential rotation, bounce/complaint handling, and operational monitoring remain pending. Analytics application behavior is deployed; country enablement remains gated.
- Repository-owned, CI-backed Playwright verification covers authentication, anonymous creation, custom aliases, and owner management across the full stack.
- Focused frontend tests, frontend CI, and full-stack E2E are the accepted current evidence; no coverage tooling or threshold is configured.
- Differentiated creation quotas and safe Angular `429` handling are implemented. Google Web Risk reputation review is implemented and runs in production `enforce` mode.

Delivered behavior is governed by its verified change evidence. Each future capability slice requires an explicit change before implementation.

## Architecture Constraints

- Use a modular monolith.
- Organize code by business feature so the repository communicates product capabilities.
- Preserve domain, application, and infrastructure boundaries within features where they add a real separation of responsibility.
- Do not organize the application into global controller, service, and repository buckets.
- Treat PostgreSQL as authoritative. Redis is an optimization, and Kafka is an integration mechanism, not an alternative source of truth.
- Add dependencies and infrastructure only when a bounded capability requires them; avoid empty packages and speculative abstractions.
- Keep delivery slices independently reviewable under the 400-line review budget, using chained PRs when necessary.

## Approved Production Topology

The initial production topology is VPS-only and live on Contabo.

| Area                    | Approved direction                                                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public gateway          | Existing Dockerized Caddy on the shared VPS is the sole listener on ports 80 and 443.                                                              |
| Angular frontend        | Caddy routes the production container; client routes remain under `/app/**`.                                                                      |
| Backend and data        | Caddy routes `/api/**`, `/r/**`, and root eight-character short codes to Spring Boot; PostgreSQL remains private and authoritative.                |
| Future VPS services     | Add Redis, single-broker Kafka in KRaft mode, and Prometheus/Grafana only when explicit consuming behavior requires them; none is implemented now. |
| Backup direction        | Keep the proven same-VPS pre-activation restore gate, then add encrypted off-server storage, automated retention, and recurring restore evidence.  |
| Image delivery          | Current deployment builds exact-revision images locally and binds manifests to image IDs; GitHub Actions and GHCR remain a future direction.       |
| Cost boundary           | Avoid Kubernetes and initially avoid managed RDS, ElastiCache, and MSK.                                                                            |

Angular keeps relative `/api/v1/links` requests and current-origin public links. Shared Caddy owns valid public TLS and routes frontend and dynamic traffic across `shortlink-edge`.

Generated short codes remain exactly eight Base62 characters, and root routing remains coupled to that fixed length. Custom aliases use the reserved `/r/{alias}` namespace, while Angular pages stay under `/app/**`. Variable-length root codes or new root namespaces require topology review. Spring Boot resolves PostgreSQL state and returns the external `302`; Caddy does not own or duplicate code-to-destination mappings.

CloudFront, private S3 frontend hosting, and Route 53 are deferred future scale options. A same-VPS PostgreSQL backup was isolated-restored before activation, but no encrypted off-server backup, retention automation, S3 bucket, or IAM policy is claimed. VPS-local Caddy Git and same-host backups remain single-host loss risks; no high availability or complete disaster recovery is claimed.

## Delivery Sequence

1. Establish and verify the backend foundation. Completed.
2. Add backend-only CI against the established `backend/` layout. Completed.
3. Establish the Angular foundation as a separate bounded change; create `frontend/` only with executable Angular tooling. Completed.
4. Add frontend CI once Angular provides executable build and test commands. Completed.
5. Specify and implement anonymous URL creation and public redirect with feature boundaries and ArchUnit coverage. Completed and archived in Engram with PASS WITH WARNINGS.
6. Specify and implement the Angular anonymous create-link journey. Completed and independently verified with PASS WITH WARNINGS.
7. Add repository-owned, CI-backed Playwright verification for the full-stack create-link journey. Completed.
8. Specify and implement backend identity, JWT security, abuse controls, and ownership assignment while preserving anonymous creation and redirects. Completed and independently verified with PASS WITH WARNINGS.
9. Complete the Angular registration, verification, recovery, session, security-transition, and logout journey. Completed and independently verified with PASS WITH WARNINGS.
10. Implement owner link management and listing as a separate bounded vertical. Completed and independently verified with PASS WITH WARNINGS.
11. Implement verified-owner custom aliases and reconcile single-origin routing. Completed and locally verified.
12. Deliver privacy-minimized owner analytics. Application behavior is implemented; release gates remain open.
13. Deliver PR1 production runtime contracts. Completed locally and independently verified with PASS WITH WARNINGS.
14. Reconcile current state and prioritize the separate abuse-safety initiative. Completed through documentation reconciliation.
15. Deliver differentiated link-creation rate limits across PostgreSQL, Spring, and both Angular creation surfaces. Completed locally in `9e40095`, `5ac4ec7`, `b7a623d`, and `e056450`; archived in Engram.
16. Deliver asynchronous destination reputation review. Completed with Google Web Risk; production runs in `enforce` mode, while monitoring and alerting remain pending.
17. Deliver shared-Caddy ingress, dedicated-network routing, recovery controls, and boundary evidence. Completed and deployed.
18. Deliver production documentation and activate the exact application release. The initial activation completed at `30eb965`; later releases are tracked in the production handoff. Git remote, GitHub, and GHCR publication remain pending.

Introduce Redis caching or Kafka events only with a bounded vertical that consumes them. Do not add speculative infrastructure ahead of behavior.

## Foundation Non-Goals

The completed `bootstrap-backend-foundation` change does not implement:

- Business endpoints or URL-shortening behavior.
- Domain entities or placeholder feature modules.
- Spring Security, JWT, Redis, Kafka, Angular, or OpenAPI.
- JPA-based business persistence.
- Production deployment or a complete CI pipeline.

See the [foundation specification](../../openspec/changes/bootstrap-backend-foundation/specs/backend-foundation/spec.md) for normative requirements and exclusions.

## Unresolved Product Decisions

Record these as decision gaps in future OpenSpec work; do not silently choose defaults or reopen behavior already governed by the archived URL vertical:

- Account/profile behavior beyond the delivered binary `anonymous | active` session and minimal verified-email `/api/v1/me` response.
- Owner behavior beyond delivered listing, filtering, pagination, logical deletion, and restoration: destination editing, search, and any future claiming policy. Historical links are currently unowned and unclaimable.
- Lifecycle semantics beyond immutable creation-time expiration and the delivered 30-day restore window.
- Analytics country gates: EU/EEA transparency and legal/privacy validation; legal basis, consent posture, and account-deletion treatment; GeoIP provider/license/update owner; retention/purge and freshness monitoring. Shared Caddy and TLS are deployed; the active revision contains the capability, but production enablement is not established.
- Redis caching boundaries, invalidation, and degraded behavior.
- Reputation operational response, monitoring, and alerting for the delivered Google Web Risk enforcement.
- Kafka event contracts, delivery guarantees, consumers, and external integrations.
- Public API error evolution, versioning, and OpenAPI publication policy.
- Dashboard behavior beyond delivered owner inventory and lifecycle actions, additional Angular journeys, and supported browser policy.
- Administration roles, moderation powers, and audit requirements.
- SMTP credential rotation, bounce/complaint handling, and operational monitoring. Resend is the intended provider through the existing Spring Mail adapter, but dated production evidence must establish the active provider without recording credentials in repository documentation.

## Deployment Decision Gaps

The VPS-only shared-Caddy topology is deployed. Remaining operational gaps are encrypted off-server backup, automated retention, recurring restore evidence, monitoring and alerting, image and release pruning, Git remote and GHCR publication, fully automated continuous deployment, and high availability. The same-VPS backup and isolated restore protect activation but do not provide disaster recovery.

## Executable Requirements

The completed [`bootstrap-backend-foundation`](../../openspec/changes/bootstrap-backend-foundation/) proposal, specification, design, and tasks define the executable foundation boundary. Later verticals retain detailed verification in bounded local handoffs. Public documentation summarizes outcomes rather than depending on private-history hashes or Engram identifiers.

Historical production-delivery evidence recorded Java 21 backend `verify` 120/120, Node `24.19.0` frontend tests 149/149, frontend production build PASS, runtime contract PASS, SSH deployment workflow PASS, exact local frontend/backend Docker builds PASS with revision labels, and passing remote activation, TLS, `/`, `/health`, and browser-render checks. The 2026-08-26 read-only reconciliation did not rerun them; it established the current release state, manifest digests, and running image bindings.

The completed rate-limit delivery retains its focused historical evidence: PR3 Java 21 tests passed 33/33, and PR4 focused Angular tests passed 66/66 with production build and Prettier checks passing. Production activation is governed by the newer deployment evidence above. No Git remote, public GitHub PR, push, or GHCR publication is claimed.
