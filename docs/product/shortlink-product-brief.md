# ShortLink Product And Technical Brief

This document is the canonical summary of confirmed project direction reconstructed from repository planning evidence and approved product direction. It is not a verbatim copy of an originating prompt. The completed backend foundation boundary is recorded in the [backend foundation OpenSpec change](../../openspec/changes/bootstrap-backend-foundation/proposal.md); the completed `url-creation-redirect`, `angular-create-link-journey`, `add-user-identity-and-link-ownership`, `add-angular-authentication-journey`, and `add-owner-link-management` verticals are archived in Engram. Custom aliases are implemented in the local three-commit chain ending at `4284da5`; analytics release-gate documentation, the local Spring trusted-peer primitive, and its integrated harness continue through `b85e530`, `073c772`, and `9d915e3`.

## Confirmed Goals

- Build ShortLink, a Bitly-style URL shortener.
- Demonstrate real Java backend competence through production-minded architecture, persistence, security, integration, testing, and delivery practices.
- Prefer reviewable vertical progress over premature infrastructure or broad scaffolding.
- Preserve requirements in repository artifacts so a fresh agent context does not depend on conversation history.

## Current Evidence

The repository contains a verified backend foundation under `backend/`: Java 21, Spring Boot 3.5.9, Maven Wrapper 3.9.11, PostgreSQL persistence through Flyway, database-backed Actuator readiness, and Compose/Testcontainers verification. Backend and frontend GitHub Actions CI are implemented. The completed backend vertical provides anonymous URL creation at `POST /api/v1/links` and public redirect resolution at `GET /{code}` with PostgreSQL as the source of truth. Creation assigns a fixed configurable lifetime, and expired redirects return `410`.

The completed Angular vertical provides the root create-link journey with trimmed submission, duplicate-request protection, safe error mapping, current-origin result construction, copy feedback and fallback, responsive accessible completion states, a relative API call, and a development proxy to the backend. Focused frontend tests run with the production build in frontend CI. Commit `b817e7d` added repository-owned Playwright evidence that exercises the full stack in a real browser and runs in dedicated CI.

Local `main` now ends at `9d915e3 test(repo): verify Caddy-to-Spring client IP trust`, after the Spring trusted-peer primitive in `073c772` and the analytics release-gate documentation in `b85e530`. The backend provides normalized unique email registration, mandatory verification and resend, recovery/reset, verified login, JWT access and refresh tokens in HttpOnly cookies, CSRF protection, refresh rotation and reuse detection, global logout/recovery revocation, PostgreSQL-backed abuse controls, and generic Problem Details with `traceId`. Anonymous creation is preserved; authenticated creation stores the owner UUID, historical links remain unowned and unclaimable, and public redirects remain anonymous.

Angular now provides registration, login, manual verification token entry, resend, recovery, manual reset token entry, session bootstrap, cross-tab session synchronization, security/revocation transition, bounded confirmed or degraded logout, and an authenticated owner dashboard. The browser-visible session remains binary, `anonymous | active`; `/api/v1/me` supplies only the verified email needed by the dashboard. Verified owners can optionally create aliases of 3-32 ASCII letters, digits, or hyphens, starting and ending with a letter or digit. Alias identity is case-insensitive while the submitted display form is preserved. Aliases resolve at `/r/{alias}`, appear in owner inventory, and follow the existing delete, restore, and expiry lifecycle. They cannot be changed or reused after reservation. Access and refresh cookies remain HttpOnly, XSRF protects mutations, and JWTs and tokens are not persisted in browser storage. Anonymous creation and exact eight-character root-code redirects remain intact. Full-stack Playwright uses ephemeral JWT keys and isolated test email-log delivery; production SES delivery is not implemented. No coverage tooling or percentage threshold is configured.

The production topology is approved but not implemented: CloudFront will be the single public gateway at `https://curtu.link`, with private S3 serving Angular and ordered dynamic behaviors forwarding API, `/r/**` alias, and exact eight-character root-code traffic to Spring Boot on the existing VPS through Caddy. The identity, authentication, owner-management, and custom-alias delivery commits are local; no Git remote is configured, and no push, remote PR, public availability, or shipment is claimed.

Link analytics is implemented for verified owners. It counts observed active `302` responses, not destination visits, and excludes unowned links and all non-`302` outcomes. One aggregate history is shared by a generated code and its alias. Owners receive daily UTC detail for the retained twelve-month window and a cumulative lifetime total, including retained inactive histories. Country output uses `Other` for named-country totals below five and explicit `Unknown`; bot output is binary (`BOT_IDENTIFIED` or `NOT_IDENTIFIED_AS_BOT`) and does not infer human activity. IP and User-Agent are transient; raw metadata, cookies, cross-request identifiers, and third-party IP sharing are prohibited. The asynchronous path is at-most-once: drops and write failures may lose analytics but never change the public redirect.

The local Spring trusted-peer primitive in `073c772` accepts one normalized IPv4 or IPv6 client IP only from configured direct Caddy peers and fails closed for untrusted peers and malformed, hostname, multi-hop, or zone-scoped values. Focused tests passed 19/19; full `test` and `verify` passed 69/69. Compose and diff checks passed. The final isolated Caddy-to-Spring harness in `9d915e3` passed 8/8 exact scenarios, including spoofed left-most `X-Forwarded-For`, trusted multi-hop and malformed-chain behavior, and direct backend bypass rejection; cleanup left no resources, and its test fixture is absent from the production JAR. The earlier pure Caddy normalization stage passed 7/7 and is intermediate evidence, not the final integrated count. Country remains disabled and resolves `Unknown`/`ZZ` without GeoIP.

## Planned Technology

| Area | Planned technology | Current status |
|---|---|---|
| Runtime and build | Java 21, Spring Boot 3.5.9, Maven Wrapper 3.9.11 | Foundation implemented and verified |
| Backend libraries | Spring Boot, Actuator, Spring Web, Data JPA, Validation, and Security | URL, identity, authentication, and ownership dependencies implemented |
| Persistence | PostgreSQL 16, Flyway | URL, alias reservation, identity, ownership, refresh-token, and abuse-control persistence implemented and verified |
| Cache and messaging | Redis, Kafka | Planned after the foundation; not implemented |
| Authentication | JWT with Spring Security | Backend identity, cookie-based access/refresh lifecycle, CSRF, revocation, abuse controls, and the Angular authentication journey implemented and verified |
| Client | Angular | Foundation, anonymous generated-link creation, verified-owner alias creation, binary-session authentication, minimal verified-email profile, and alias-aware owner dashboard implemented and verified |
| Local environment | Docker Compose | PostgreSQL 16 service and readiness implemented and verified |
| API contract | OpenAPI | Planned; not implemented |
| Testing | JUnit 5, Mockito, Testcontainers, ArchUnit, Vitest, Playwright | Backend verification, focused frontend tests, and repository-owned full-stack browser E2E cover custom aliases and owner analytics; no coverage tooling or threshold is configured |
| Delivery | GitHub Actions | Backend, frontend, and full-stack E2E CI implemented |
| Production topology | Single `curtu.link` CloudFront gateway with private S3 static origin and VPS custom origin; Spring Boot and PostgreSQL remain on the VPS | Local Spring trust primitive delivered; production deployment not implemented |

Exact dependency versions and executable contracts belong in the relevant OpenSpec design and build files, not in this durable brief.

## Planned Capabilities

- URL creation and public redirect are implemented core product capabilities.
- Persistent link data uses PostgreSQL as the source of truth.
- Backend identity, authentication, authorization, and ownership assignment for newly created links are implemented. Historical links remain unowned and unclaimable.
- The Angular anonymous create-link, authentication, and owner-management journeys are implemented. The profile boundary exposes only verified email; broader account/profile editing remains planned.
- Owner-scoped listing uses signed keyset cursors and supports reversible logical deletion with a database-enforced 30-day restore window. Historical links remain unowned and non-administrable.
- Verified owners can create immutable custom aliases at `/r/{alias}`. Alias canonical identity is case-insensitive, reservations are never reused, and owner inventory and lifecycle actions expose the preserved display form.
- Destination editing, custom expiry, lifecycle policies beyond the current restore window, administration/roles, production email, caching, messaging, integrations, and API documentation remain planned capability areas. Analytics application behavior is delivered; production release and country enablement remain gated.
- Repository-owned, CI-backed Playwright verification covers authentication, anonymous creation, custom aliases, and owner management across the full stack.
- Focused frontend tests, frontend CI, and full-stack E2E are the accepted current evidence; no coverage tooling or threshold is configured.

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

The production direction is a hybrid VPS and AWS topology. It is an approved deployment target, not evidence of deployed infrastructure.

| Area                    | Approved direction                                                                                                                                 |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public gateway          | Use CloudFront as the only browser-visible origin at `https://curtu.link`.                                                                         |
| Angular frontend        | Serve the production build through CloudFront from a private Amazon S3 origin; reserve future client routes under `/app/**`.                       |
| Backend and data        | Route `/api/**`, `/r/**` aliases, and root eight-character short codes through CloudFront to a protected VPS custom origin, then Caddy, Spring Boot, and PostgreSQL. |
| Future VPS services     | Add Redis, single-broker Kafka in KRaft mode, and Prometheus/Grafana only when explicit consuming behavior requires them; none is implemented now. |
| AWS supporting services | Store encrypted off-server PostgreSQL backups in Amazon S3. Use Amazon SES for future production email. Route 53 remains optional.                 |
| Image delivery          | Publish versioned container images through GitHub Actions and GHCR as the approved direction; this pipeline is not implemented.                    |
| Cost boundary           | Avoid Kubernetes and initially avoid managed RDS, ElastiCache, and MSK.                                                                            |

The registered production domain is `curtu.link`, and the browser sees only `https://curtu.link`. Angular keeps relative `/api/v1/links` requests and current-origin public links. CloudFront routes `/api/**`, `/r/**`, and root eight-character short-code paths to the VPS without caching them; all remaining application/static paths use private S3. A future infrastructure-only origin hostname may support CloudFront-to-Caddy TLS but is not a public application domain.

Generated short codes remain exactly eight Base62 characters, and root routing remains coupled to that fixed length. Custom aliases use the reserved `/r/{alias}` namespace, while Angular pages stay under `/app/**`. Variable-length root codes or new root namespaces require topology review. Spring Boot resolves PostgreSQL state and returns the external `302`; CloudFront and Caddy do not own or duplicate code-to-destination mappings.

## Delivery Sequence

1. Establish and verify the backend foundation. Completed.
2. Add backend-only CI against the established `backend/` layout. Completed.
3. Establish the Angular foundation as a separate bounded change; create `frontend/` only with executable Angular tooling. Completed.
4. Add frontend CI once Angular provides executable build and test commands. Completed.
5. Specify and implement anonymous URL creation and public redirect with feature boundaries and ArchUnit coverage. Completed and archived in Engram with PASS WITH WARNINGS.
6. Specify and implement the Angular anonymous create-link journey. Completed, independently verified, archived in Engram with PASS WITH WARNINGS, and committed through `7409570`.
7. Add repository-owned, CI-backed Playwright verification for the full-stack create-link journey. Completed in `b817e7d`.
8. Specify and implement backend user identity, JWT security, abuse controls, and ownership assignment while preserving anonymous creation and redirects. Completed in local commit `402437a`, independently verified with PASS WITH WARNINGS, and archived in Engram at #4078.
9. Complete the Angular registration, login, verification, recovery, session, security-transition, and logout journey. Completed through local commit `ff7b89f`, independently verified with PASS WITH WARNINGS, and archived in Engram at #4190.
10. Implement owner link management and listing as a separate bounded vertical. Completed through local commit `6b97f21`, independently verified with PASS WITH WARNINGS, and archived in Engram at #4274.
11. Implement verified-owner custom aliases and reconcile single-origin routing. Completed in local commits `d0b1b5d`, `8d2c69b`, and `4284da5`.
12. Deliver analytics/statistics with explicit privacy, retention, moderation, and audit boundaries. Application behavior is complete locally in `a5ca2bd`, `fab3992`, `0c4abbc`, and `168bd9d`; release gates remain open work.
13. Assign production ingress ownership and implement deployed CloudFront/Caddy origin controls, maintained ranges, TLS, firewall and direct-origin denial; then resolve GeoIP ownership/licensing, legal/privacy validation, retention/purge monitoring, and country enablement safeguards.
14. Design and implement infrastructure and product deployment through bounded slices that preserve the approved single-origin topology.

Introduce Redis caching, Kafka events, or production email infrastructure only with a bounded vertical that consumes it. Do not add speculative infrastructure ahead of behavior.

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
- Custom expiration and lifecycle semantics beyond immutable aliases and the delivered 30-day restore window. Fixed configurable expiry and public `404`/`410` behavior already exist.
- Analytics production gates: EU/EEA transparency and legal/privacy validation; legal basis, consent posture, and account-deletion treatment; GeoIP provider/license/update owner; deployed origin protection, maintained CloudFront ranges, Caddy normalization, TLS, firewall/direct-origin denial, and deployment-level proxy-chain evidence; retention/purge and freshness monitoring. The Spring primitive in `073c772` and local integrated harness in `9d915e3` are delivered, but these production conditions are not approved or enabled.
- Redis caching boundaries, invalidation, degraded behavior, and rate-limiting policy.
- Kafka event contracts, delivery guarantees, consumers, and external integrations.
- Public API error evolution, versioning, and OpenAPI publication policy.
- Dashboard behavior beyond delivered owner inventory and lifecycle actions, additional Angular journeys, and supported browser policy.
- Administration roles, moderation powers, and audit requirements.
- Production email provider behavior and SES operational policy. Logging and configurable SMTP ports already exist.

## Deployment Decision Gaps

The topology and `curtu.link` public origin are approved, but deployment remains intentionally unresolved. Production ingress ownership must be assigned before a bounded deployment slice defines exact CloudFront behaviors and maintained ranges, private S3 origin access, DNS, certificates and TLS, the infrastructure-only VPS origin hostname, Caddy origin protection, firewall/direct-origin denial, provisioning, backup, image publishing, and operational configuration. None of those assets is claimed to exist.

## Executable Requirements

The completed [`bootstrap-backend-foundation`](../../openspec/changes/bootstrap-backend-foundation/) proposal, specification, design, and tasks define the executable foundation boundary. Formal archival is recorded in Engram; these files remain historical artifacts at their existing OpenSpec paths. The completed `url-creation-redirect` vertical is archived in Engram at evidence revision `sha256:02d6513a84f5b807014b57f456499277f1ac8b2dde213cc55f43b1f92e65a2f2`. The completed `angular-create-link-journey` is archived in Engram at evidence revision `sha256:ecb369a3e6766882a3172f324758edc74919b4b90b3582eeac2030e475683b3a`.

The completed `add-user-identity-and-link-ownership` change is archived in Engram at #4078. Final independent verification is PASS WITH WARNINGS at evidence revision `sha256:c382e4700d83cd6202dfb6d810754b4dae375341f62101f431590d28e2eb32ac`: 8/8 requirements, 15/15 scenarios, and 9/9 tasks; focused 15, test/verify 20, E2E 2, with Compose and diff checks passing. The remaining warnings are the maintainer-accepted Standard-mode absence of pre-edit RED chronology for ownership task 3.1 and no configured coverage tooling or threshold. Later product capabilities require separate changes rather than expansion of completed scope.

The completed `add-angular-authentication-journey` change is archived in Engram at #4190. Final independent verification #4112 is PASS WITH WARNINGS: frontend tests passed 57/57, the production build passed, Playwright passed 4/4, and the change satisfied 7/7 requirements, 7/7 scenarios, and 15/15 tasks. Receipt-driven review was disabled for this completed local change. Remaining warnings are the absence of configured coverage tooling or a threshold and existing non-fatal npm configuration warnings. At that boundary, dashboard, profile, owner-management, production SES, and deployment capabilities still required separate changes.

The completed `add-owner-link-management` change is archived in Engram at #4274. Final independent verification #4227 is PASS WITH WARNINGS at evidence revision `sha256:2c320470e0f51973c0ef31c112ac92a82c0799e73a7379a50243b1c956f2b7e2`: 15/15 tasks, 6/6 requirements, and 6/6 scenarios; backend 33/33; explicit owner/public integration 14/14; cursor tampering 30/30; frontend 63/63; and Playwright 5/5. Maven verify, frontend build, Compose validation, candidate secret scan, diff check, and cleanup passed. Warnings are Surefire's default exclusion of `*IT`, existing non-fatal Mockito/Hikari/npm output, and no configured coverage tooling or threshold. No push or remote PR was created.

The custom-alias capability is implemented in local commits `d0b1b5d`, `8d2c69b`, and `4284da5`. Recorded verification passed Maven 41/41, explicit `*IT` integration 29/29, Angular unit tests 72/72, the production frontend build, two selected Playwright journeys, Compose validation, and `git diff --check`. The browser journeys covered anonymous compatibility, verified-owner creation, case-insensitive resolution, dashboard display, delete/restore lifecycle, and owner isolation. Java 21 and Node 24.19.0 through fnm were used; system Node 24.13.0 is below Angular's requirement. E2E used a process-local `SHORTLINK_CURSOR_SECRET`, and no credential was committed. RDD was disabled clone-locally, so no receipt review or approval is claimed. No Git remote is configured, and the commits remain local.
