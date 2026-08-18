# ShortLink Product And Technical Brief

This document is the canonical summary of confirmed project direction reconstructed from repository planning evidence and approved product direction. It is not a verbatim copy of an originating prompt. The completed backend foundation boundary is recorded in the [backend foundation OpenSpec change](../../openspec/changes/bootstrap-backend-foundation/proposal.md); the completed `url-creation-redirect` and `angular-create-link-journey` verticals are archived in Engram.

## Confirmed Goals

- Build ShortLink, a Bitly-style URL shortener.
- Demonstrate real Java backend competence through production-minded architecture, persistence, security, integration, testing, and delivery practices.
- Prefer reviewable vertical progress over premature infrastructure or broad scaffolding.
- Preserve requirements in repository artifacts so a fresh agent context does not depend on conversation history.

## Current Evidence

The repository contains a verified backend foundation under `backend/`: Java 21, Spring Boot 3.5.9, Maven Wrapper 3.9.11, PostgreSQL persistence through Flyway, database-backed Actuator readiness, and Compose/Testcontainers verification. Backend and frontend GitHub Actions CI are implemented. The completed backend vertical provides anonymous URL creation at `POST /api/v1/links` and public redirect resolution at `GET /{code}` with PostgreSQL as the source of truth. Creation assigns a fixed configurable lifetime, and expired redirects return `410`.

The completed Angular vertical provides the root create-link journey with trimmed submission, duplicate-request protection, safe error mapping, current-origin result construction, copy feedback and fallback, responsive accessible completion states, a relative API call, and a development proxy to the backend. Focused frontend tests run with the production build in frontend CI. Commit `b817e7d` added repository-owned Playwright evidence that exercises the full stack in a real browser and runs in dedicated CI.

Frontend coverage measurement, percentage thresholds, and report publication are intentionally not planned. For this portfolio, focused frontend tests, frontend CI, and full-stack E2E are the accepted proportional evidence. The production topology is approved but not implemented: CloudFront will be the single public gateway at `https://curtu.link`, with private S3 serving Angular and ordered dynamic behaviors forwarding API and short-link traffic to Spring Boot on the existing VPS through Caddy.

## Planned Technology

| Area | Planned technology | Current status |
|---|---|---|
| Runtime and build | Java 21, Spring Boot 3.5.9, Maven Wrapper 3.9.11 | Foundation implemented and verified |
| Backend libraries | Spring Boot, Actuator, Spring Web, Data JPA, and Validation; Security as capabilities require | URL creation and redirect dependencies implemented; Security remains future work |
| Persistence | PostgreSQL 16, Flyway | URL creation and redirect persistence implemented and verified |
| Cache and messaging | Redis, Kafka | Planned after the foundation; not implemented |
| Authentication | JWT with Spring Security | Planned; not implemented |
| Client | Angular | Foundation and anonymous create-link journey implemented and verified |
| Local environment | Docker Compose | PostgreSQL 16 service and readiness implemented and verified |
| API contract | OpenAPI | Planned; not implemented |
| Testing | JUnit 5, Mockito, Testcontainers, ArchUnit, Vitest, Playwright | Backend verification, focused frontend tests, and repository-owned full-stack browser E2E implemented; frontend coverage measurement is intentionally outside scope |
| Delivery | GitHub Actions | Backend, frontend, and full-stack E2E CI implemented |
| Production topology | Single `curtu.link` CloudFront gateway with private S3 static origin and VPS custom origin; Spring Boot and PostgreSQL remain on the VPS | Approved direction; deployment not implemented |

Exact dependency versions and executable contracts belong in the relevant OpenSpec design and build files, not in this durable brief.

## Planned Capabilities

- URL creation and public redirect are implemented core product capabilities.
- Persistent link data uses PostgreSQL as the source of truth.
- The Angular anonymous create-link journey is implemented; authenticated management and other client journeys remain subject to explicit product decisions.
- User/profile, authentication and authorization, management/listing, lifecycle controls, caching, messaging, analytics, integrations, and API documentation remain planned capability areas.
- Repository-owned, CI-backed Playwright verification covers the anonymous create-link journey across the full stack.
- Focused frontend tests, frontend CI, and full-stack E2E are the accepted evidence; frontend coverage measurement is intentionally not planned for this portfolio.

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
| Backend and data        | Route `/api/**` and root eight-character short codes through CloudFront to a protected VPS custom origin, then Caddy, Spring Boot, and PostgreSQL. |
| Future VPS services     | Add Redis, single-broker Kafka in KRaft mode, and Prometheus/Grafana only when explicit consuming behavior requires them; none is implemented now. |
| AWS supporting services | Store encrypted off-server PostgreSQL backups in Amazon S3. Use Amazon SES for future production email. Route 53 remains optional.                 |
| Image delivery          | Publish versioned container images through GitHub Actions and GHCR as the approved direction; this pipeline is not implemented.                    |
| Cost boundary           | Avoid Kubernetes and initially avoid managed RDS, ElastiCache, and MSK.                                                                            |

The registered production domain is `curtu.link`, and the browser sees only `https://curtu.link`. Angular keeps relative `/api/v1/links` requests and current-origin public links. CloudFront routes `/api/**` and root eight-character short-code paths to the VPS without caching them; all remaining application/static paths use private S3. A future infrastructure-only origin hostname may support CloudFront-to-Caddy TLS but is not a public application domain.

Current short codes are exactly eight Base62 characters, so root routing is coupled to that fixed length. Future Angular pages stay under `/app/**`; custom aliases or variable-length codes require topology review. Spring Boot resolves PostgreSQL state and returns the external `302`; CloudFront and Caddy do not own or duplicate code-to-destination mappings.

## Delivery Sequence

1. Establish and verify the backend foundation. Completed.
2. Add backend-only CI against the established `backend/` layout. Completed.
3. Establish the Angular foundation as a separate bounded change; create `frontend/` only with executable Angular tooling. Completed.
4. Add frontend CI once Angular provides executable build and test commands. Completed.
5. Specify and implement anonymous URL creation and public redirect with feature boundaries and ArchUnit coverage. Completed and archived in Engram with PASS WITH WARNINGS.
6. Specify and implement the Angular anonymous create-link journey. Completed, independently verified, archived in Engram with PASS WITH WARNINGS, and committed through `7409570`.
7. Add repository-owned, CI-backed Playwright verification for the full-stack create-link journey. Completed in `b817e7d`.
8. Design and implement the approved single-origin CloudFront topology through bounded deployment slices.
9. Select the next product vertical after the deployment slice, resolving only the business decisions required for that vertical; this brief does not invent its priority.

Introduce Redis caching, Kafka events, or Mailpit-backed identity/email infrastructure only with a bounded vertical that consumes it. Do not add speculative infrastructure ahead of behavior.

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

- Identity, authentication, authorization, and link ownership beyond anonymous creation, including any JWT lifecycle.
- Link management and listing behavior, visibility, search, and pagination.
- Custom aliases, custom expiration, deletion, and lifecycle semantics. Fixed configurable expiry and `410` behavior already exist.
- Analytics scope, retention, consent, and privacy expectations.
- Redis caching boundaries, invalidation, degraded behavior, and rate-limiting policy.
- Kafka event contracts, delivery guarantees, consumers, and external integrations.
- Public API error evolution, versioning, and OpenAPI publication policy.
- Additional Angular journeys and supported browser policy.

## Deployment Decision Gaps

The topology and `curtu.link` public origin are approved, but deployment remains intentionally unresolved. A bounded deployment slice must define exact CloudFront behaviors and policies, private S3 origin access, DNS, certificates, the infrastructure-only VPS origin hostname, Caddy origin protection, provisioning, backup, image-publishing, and operational configuration without claiming those assets already exist.

## Executable Requirements

The completed [`bootstrap-backend-foundation`](../../openspec/changes/bootstrap-backend-foundation/) proposal, specification, design, and tasks define the executable foundation boundary. Formal archival is recorded in Engram; these files remain historical artifacts at their existing OpenSpec paths. The completed `url-creation-redirect` vertical is archived in Engram at evidence revision `sha256:02d6513a84f5b807014b57f456499277f1ac8b2dde213cc55f43b1f92e65a2f2`. The completed `angular-create-link-journey` is archived in Engram at evidence revision `sha256:ecb369a3e6766882a3172f324758edc74919b4b90b3582eeac2030e475683b3a`. Later product capabilities require separate changes rather than expansion of completed scope.
