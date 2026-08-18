# Proposal: Bootstrap Backend Foundation

> **Historical layout note:** This completed change artifact documents the pre-relocation root backend layout and remains historical evidence. Formal archival was recorded in Engram; these OpenSpec files remain in place and were not moved to an OpenSpec archive directory. After a later mechanical repository relocation, executable backend paths live under `backend/`; current backend commands run from that directory, for example `(cd backend && ./mvnw verify)`. This note does not rewrite the original acceptance criteria or make the relocation part of this completed change.

## Intent

ShortLink is currently a greenfield OpenSpec project with no executable build or backend. Establish a small, reviewable foundation so a fresh checkout can build, start against PostgreSQL, apply Flyway, and expose a database-backed health/readiness boundary. This creates the verification path without pretending planned commands already work.

## Scope

### In Scope
- Java 21/Spring Boot 3 Maven project with Maven Wrapper and minimal application entry point.
- PostgreSQL Docker Compose service, health/readiness configuration, environment-based connection settings, and Flyway `V1` bootstrap migration.
- Startup/database smoke verification proving PostgreSQL reachability and migration application; commit only safe examples or local defaults, never real credentials.

### Out of Scope
- Business endpoints, URL-shortening behavior, domain entities, or the POST/redirect vertical slice.
- JWT/Spring Security, Redis, Kafka, Angular, OpenAPI, placeholder feature packages, and unrelated infrastructure.

## Capabilities

### New Capabilities
- `backend-foundation`: Executable Spring Boot foundation with PostgreSQL connectivity, Flyway bootstrap, and database-backed health verification.

### Modified Capabilities
- None.

## Approach

Create the minimal Spring Boot dependency set for startup, Actuator health, JDBC/Flyway, and PostgreSQL. Configure all connection values through environment variables, with clearly non-secret `.env.example` placeholders/local development defaults. Add Compose health checks and deterministic startup behavior, a repeatable `V1__bootstrap.sql`, and a bounded integration smoke test using the created Maven verification path. Keep the root package ready for later feature-first modular boundaries without adding empty domains. Target the 400-line review budget.

## Affected Areas

| Area | Impact | Description |
|------|--------|-------------|
| `pom.xml`, `.mvn/`, `mvnw*` | New | Java 21/Spring Boot build and executable wrapper. |
| `src/main/java/...` | New | Minimal application entry point and health boundary. |
| `src/main/resources/` | New | Environment configuration and Flyway migration. |
| `docker-compose.yml`, `.env.example` | New | Reproducible PostgreSQL dependency without secrets. |
| `src/test/...` | New | Startup/database smoke verification. |

## Risks

| Risk | Likelihood | Mitigation |
|------|------------|------------|
| Local PostgreSQL startup or credentials are flaky | Med | Compose health checks, environment overrides, and explicit migration ordering. |
| Foundation is perceived as inert scaffolding | Med | Make database-backed health and migration success measurable acceptance criteria. |

## Rollback Plan

Revert the foundation files and stop the Compose service. Because the project is greenfield, discard only the disposable local PostgreSQL volume; preserve any externally managed data if the setup is later reused.

## Dependencies

- Java 21 and Docker Compose for local verification; network access may be required to bootstrap Maven dependencies and the PostgreSQL image.

## Success Criteria

- [ ] `./mvnw verify` is created by this change and passes after PostgreSQL is available.
- [ ] A fresh checkout can start PostgreSQL, boot Spring Boot, apply Flyway `V1`, and report database-backed health/readiness.
- [ ] No real credentials or out-of-scope feature code is committed, and authored changes remain within the 400-line review budget.
