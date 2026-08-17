# ShortLink Product And Technical Brief

This document is the canonical summary of confirmed project direction reconstructed from repository planning evidence and approved product direction. It is not a verbatim copy of an originating prompt. Executable requirements for the current delivery live in the [backend foundation OpenSpec change](../../openspec/changes/bootstrap-backend-foundation/proposal.md).

## Confirmed Goals

- Build ShortLink, a Bitly-style URL shortener.
- Demonstrate real Java backend competence through production-minded architecture, persistence, security, integration, testing, and delivery practices.
- Prefer reviewable vertical progress over premature infrastructure or broad scaffolding.
- Preserve requirements in repository artifacts so a fresh agent context does not depend on conversation history.

## Current Evidence

The repository currently contains OpenSpec planning for the backend foundation. It does not yet contain application source, a Maven build or wrapper, an executable test runner, Docker Compose services, or CI configuration. No planned runtime technology or business capability should be described as implemented until repository code and verification evidence exist.

## Planned Technology

| Area | Planned technology | Current status |
|---|---|---|
| Runtime and build | Java 21, Spring Boot 3, Maven | Foundation specified; not implemented |
| Backend libraries | Spring Web, Spring Security, Spring Data JPA, Validation | Planned; only the minimum foundation dependencies are in current scope |
| Persistence | PostgreSQL, Flyway | Foundation specified; not implemented |
| Cache and messaging | Redis, Kafka | Planned after the foundation; not implemented |
| Authentication | JWT with Spring Security | Planned; not implemented |
| Client | Angular | Planned; not implemented |
| Local environment | Docker Compose | PostgreSQL setup specified; not implemented |
| API contract | OpenAPI | Planned; not implemented |
| Testing | JUnit 5, Mockito, Testcontainers | Planned; foundation integration verification specified but not implemented |
| Delivery | GitHub Actions | Planned; not implemented |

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

1. Establish the executable backend foundation: Java/Spring Boot/Maven, Docker Compose PostgreSQL, Flyway, and database-backed health verification.
2. Complete foundation hardening through the reviewable slices defined in the [active task plan](../../openspec/changes/bootstrap-backend-foundation/tasks.md).
3. Specify the first business capability before implementation. Current planning notes identify user/profile ordering and the URL creation/redirect slice as a decision that must be confirmed rather than assumed.
4. Add security, Redis, Kafka, Angular, OpenAPI, and CI when their bounded changes have explicit requirements and dependencies.

## Foundation Non-Goals

The active `bootstrap-backend-foundation` change does not implement:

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

The current active change is [`bootstrap-backend-foundation`](../../openspec/changes/bootstrap-backend-foundation/). Its proposal, specification, design, and tasks define the executable foundation boundary. Later product capabilities require separate changes rather than expansion of the foundation scope.
