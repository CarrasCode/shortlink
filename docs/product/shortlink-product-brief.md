# ShortLink Product And Technical Brief

This document is the canonical summary of confirmed project direction reconstructed from repository planning evidence and approved product direction. It is not a verbatim copy of an originating prompt. The completed backend foundation boundary is recorded in the [backend foundation OpenSpec change](../../openspec/changes/bootstrap-backend-foundation/proposal.md).

## Confirmed Goals

- Build ShortLink, a Bitly-style URL shortener.
- Demonstrate real Java backend competence through production-minded architecture, persistence, security, integration, testing, and delivery practices.
- Prefer reviewable vertical progress over premature infrastructure or broad scaffolding.
- Preserve requirements in repository artifacts so a fresh agent context does not depend on conversation history.

## Current Evidence

The repository contains a verified backend foundation under `backend/`: Java 21, Spring Boot 3.5.9, Maven Wrapper 3.9.11, Flyway `V1`, database-backed Actuator readiness, a positive Testcontainers smoke path, and hardened Compose/Testcontainers negative probes. Root Docker Compose supplies PostgreSQL 16 as shared local orchestration. Backend-only GitHub Actions CI validates Compose configuration and runs the canonical Maven verification command. The foundation is formally verified and archived in Engram; its OpenSpec files remain in place as historical artifacts rather than in an OpenSpec archive directory. `frontend/` contains a standalone Angular foundation with routing, SCSS, npm, Vitest, a pinned Node.js runtime, and dedicated GitHub Actions CI; business capabilities do not exist yet.

## Planned Technology

| Area | Planned technology | Current status |
|---|---|---|
| Runtime and build | Java 21, Spring Boot 3.5.9, Maven Wrapper 3.9.11 | Foundation implemented and verified |
| Backend libraries | Spring Boot and Actuator; Spring Web, Security, Data JPA, and Validation as capabilities require | Foundation runtime implemented; capability dependencies remain bounded future work |
| Persistence | PostgreSQL 16, Flyway | Compose PostgreSQL and Flyway `V1` implemented and verified; business persistence not implemented |
| Cache and messaging | Redis, Kafka | Planned after the foundation; not implemented |
| Authentication | JWT with Spring Security | Planned; not implemented |
| Client | Angular | Standalone foundation implemented; business journeys not implemented |
| Local environment | Docker Compose | PostgreSQL 16 service and readiness implemented and verified |
| API contract | OpenAPI | Planned; not implemented |
| Testing | JUnit 5, Mockito, Testcontainers, Vitest | Backend foundation verification and frontend shell unit testing implemented; browser testing not configured |
| Delivery | GitHub Actions | Backend and frontend CI implemented |

Exact dependency versions and executable contracts belong in the relevant OpenSpec design and build files, not in this durable brief.

## Planned Capabilities

- URL shortening and redirect behavior are core product capabilities.
- Persistent link data will use PostgreSQL as the source of truth.
- User/profile, authentication and authorization, caching, messaging, API documentation, and an Angular client are planned capability areas.
- Automated unit, integration, and later browser-level verification are planned as appropriate to each boundary.

These capability areas do not define detailed business rules. Each requires its own OpenSpec change before implementation.

## Architecture Constraints

- Use a modular monolith.
- Organize code by business feature so the repository communicates product capabilities.
- Preserve domain, application, and infrastructure boundaries within features where they add a real separation of responsibility.
- Do not organize the application into global controller, service, and repository buckets.
- Treat PostgreSQL as authoritative. Redis is an optimization, and Kafka is an integration mechanism, not an alternative source of truth.
- Add dependencies and infrastructure only when a bounded capability requires them; avoid empty packages and speculative abstractions.
- Keep delivery slices independently reviewable under the 400-line review budget, using chained PRs when necessary.

## Delivery Sequence

1. Reconcile repository hygiene and decide how to handle the current uncommitted hardening candidate.
2. Add backend-only CI against the established `backend/` layout.
3. Establish the Angular foundation as a separate bounded change; create `frontend/` only with executable Angular tooling. Completed.
4. Add frontend CI once Angular provides executable build and test commands. Completed.
5. Specify and implement the first business vertical with feature boundaries and ArchUnit coverage; user/profile versus URL creation/redirect ordering remains an explicit decision gap.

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

Record these as decision gaps in future OpenSpec work; do not silently choose defaults:

- Whether user/profile capability precedes the first URL creation and redirect slice.
- Link code generation, uniqueness, collision handling, and code length.
- Accepted destination URL schemes and validation policy.
- Redirect status and behavior for missing, disabled, or invalid links.
- Anonymous versus authenticated creation and link ownership rules.
- Custom aliases, expiration, deletion, and lifecycle semantics.
- Analytics scope, event semantics, retention, and privacy expectations.
- Authorization roles and JWT issuance, refresh, revocation, and storage rules.
- Redis caching boundaries, invalidation policy, and degraded behavior.
- Kafka event contracts, delivery guarantees, consumers, and failure handling.
- Public API error format, versioning, rate limits, and OpenAPI publication policy.
- Angular user journeys and browser support.
- Deployment targets, operational objectives, observability, and CI release policy.

## Executable Requirements

The completed [`bootstrap-backend-foundation`](../../openspec/changes/bootstrap-backend-foundation/) proposal, specification, design, and tasks define the executable foundation boundary. Formal archival is recorded in Engram; these files remain historical artifacts at their existing OpenSpec paths. Later product capabilities require separate changes rather than expansion of that completed scope.
