# ShortLink Product And Technical Brief

This document is the canonical summary of confirmed project direction reconstructed from repository planning evidence and approved product direction. It is not a verbatim copy of an originating prompt. The completed backend foundation boundary is recorded in the [backend foundation OpenSpec change](../../openspec/changes/bootstrap-backend-foundation/proposal.md); the completed `url-creation-redirect` vertical is archived in Engram.

## Confirmed Goals

- Build ShortLink, a Bitly-style URL shortener.
- Demonstrate real Java backend competence through production-minded architecture, persistence, security, integration, testing, and delivery practices.
- Prefer reviewable vertical progress over premature infrastructure or broad scaffolding.
- Preserve requirements in repository artifacts so a fresh agent context does not depend on conversation history.

## Current Evidence

The repository contains a verified backend foundation under `backend/`: Java 21, Spring Boot 3.5.9, Maven Wrapper 3.9.11, PostgreSQL persistence through Flyway, database-backed Actuator readiness, and Compose/Testcontainers verification. Backend and frontend GitHub Actions CI are implemented. The completed backend vertical provides anonymous URL creation at `POST /api/v1/links` and public redirect resolution at `GET /{code}` with PostgreSQL as the source of truth; it is verified and archived in Engram. `frontend/` contains a standalone Angular foundation with routing, SCSS, npm, Vitest, a pinned Node.js runtime, and dedicated CI, but no business journey.

## Planned Technology

| Area | Planned technology | Current status |
|---|---|---|
| Runtime and build | Java 21, Spring Boot 3.5.9, Maven Wrapper 3.9.11 | Foundation implemented and verified |
| Backend libraries | Spring Boot, Actuator, Spring Web, Data JPA, and Validation; Security as capabilities require | URL creation and redirect dependencies implemented; Security remains future work |
| Persistence | PostgreSQL 16, Flyway | URL creation and redirect persistence implemented and verified |
| Cache and messaging | Redis, Kafka | Planned after the foundation; not implemented |
| Authentication | JWT with Spring Security | Planned; not implemented |
| Client | Angular | Standalone foundation implemented; business journeys not implemented |
| Local environment | Docker Compose | PostgreSQL 16 service and readiness implemented and verified |
| API contract | OpenAPI | Planned; not implemented |
| Testing | JUnit 5, Mockito, Testcontainers, ArchUnit, Vitest | Backend feature and persistence verification plus frontend shell unit testing implemented; browser testing not configured |
| Delivery | GitHub Actions | Backend and frontend CI implemented |

Exact dependency versions and executable contracts belong in the relevant OpenSpec design and build files, not in this durable brief.

## Planned Capabilities

- URL creation and public redirect are implemented core product capabilities.
- Persistent link data uses PostgreSQL as the source of truth.
- User/profile, authentication and authorization, caching, messaging, API documentation, and an Angular client are planned capability areas.
- Automated unit, integration, and later browser-level verification are planned as appropriate to each boundary.

Delivered behavior is governed by its verified change evidence. Each future capability slice requires an explicit change before implementation.

## Architecture Constraints

- Use a modular monolith.
- Organize code by business feature so the repository communicates product capabilities.
- Preserve domain, application, and infrastructure boundaries within features where they add a real separation of responsibility.
- Do not organize the application into global controller, service, and repository buckets.
- Treat PostgreSQL as authoritative. Redis is an optimization, and Kafka is an integration mechanism, not an alternative source of truth.
- Add dependencies and infrastructure only when a bounded capability requires them; avoid empty packages and speculative abstractions.
- Keep delivery slices independently reviewable under the 400-line review budget, using chained PRs when necessary.

## Delivery Sequence

1. Establish and verify the backend foundation. Completed.
2. Add backend-only CI against the established `backend/` layout. Completed.
3. Establish the Angular foundation as a separate bounded change; create `frontend/` only with executable Angular tooling. Completed.
4. Add frontend CI once Angular provides executable build and test commands. Completed.
5. Specify and implement anonymous URL creation and public redirect with feature boundaries and ArchUnit coverage. Completed and archived in Engram with PASS WITH WARNINGS.
6. Reconcile and explicitly select the next bounded phase. URL security/cache, an Angular journey, and identity/profile remain candidates; this brief does not choose their order.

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

- Which next bounded phase has priority: URL security/cache, an Angular journey, or identity/profile.
- Authentication requirements and link ownership rules beyond the delivered anonymous creation boundary.
- Custom aliases, expiration, deletion, and lifecycle semantics.
- Analytics scope, event semantics, retention, and privacy expectations.
- Authorization roles and JWT issuance, refresh, revocation, and storage rules.
- Redis caching boundaries, invalidation policy, and degraded behavior.
- Kafka event contracts, delivery guarantees, consumers, and failure handling.
- Public API error format, versioning, rate limits, and OpenAPI publication policy.
- Angular user journeys and browser support.
- Deployment targets, operational objectives, observability, and CI release policy.

## Executable Requirements

The completed [`bootstrap-backend-foundation`](../../openspec/changes/bootstrap-backend-foundation/) proposal, specification, design, and tasks define the executable foundation boundary. Formal archival is recorded in Engram; these files remain historical artifacts at their existing OpenSpec paths. The completed `url-creation-redirect` vertical is archived in Engram at evidence revision `sha256:02d6513a84f5b807014b57f456499277f1ac8b2dde213cc55f43b1f92e65a2f2`. Later product capabilities require separate changes rather than expansion of either completed scope.
