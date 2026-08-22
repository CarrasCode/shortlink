## Exploration: Bootstrap backend foundation

> **Historical layout note:** This completed change artifact documents the pre-relocation root backend layout and remains historical evidence. Formal archival was recorded in Engram; these OpenSpec files remain in place and were not moved to an OpenSpec archive directory. After a later mechanical repository relocation, executable backend paths live under `backend/`; current backend commands run from that directory, for example `(cd backend && ./mvnw verify)`. This note does not rewrite the original acceptance criteria or make the relocation part of this completed change.

### Current State
ShortLink is confirmed greenfield. The project has no Git repository, application source, Maven build descriptor, Maven wrapper, executable test runner, CI configuration, or implemented backend behavior; only the OpenSpec bootstrap and local SDD metadata exist. The approved direction is a Java 21/Spring Boot 3 modular monolith with feature-first packages and domain/application/infrastructure boundaries. PostgreSQL is the source of truth, while Redis, Kafka, JWT, and the Angular client are planned later. The stated early sequence is Spring project, Docker, PostgreSQL, and Flyway before business features and distributed concerns.

### Affected Areas
- `pom.xml`, `.mvn/`, `mvnw`, `mvnw.cmd` — establish the Java 21/Spring Boot build and make verification executable.
- `src/main/java/.../ShortLinkApplication.java` — provide the minimal backend entry point without introducing global controller/service/repository folders.
- `src/main/resources/application.yml` — configure environment-based PostgreSQL connectivity and Flyway for local execution.
- `docker-compose.yml` and `.env.example` — provide a reproducible PostgreSQL development dependency without committing credentials.
- `src/main/resources/db/migration/V1__bootstrap.sql` — create the first explicit, repeatable Flyway boundary.
- `src/test/...` — add a bounded startup/database smoke test once the test runner exists; no business behavior is required in this change.

### Approaches
1. **Foundation-only** — Create the Maven/Spring Boot skeleton, Docker Compose PostgreSQL service, Flyway bootstrap, environment configuration, and a startup/database verification boundary. Defer JPA domain modeling, JWT, Redis, Kafka, and link behavior.
   - Pros: Fits the 400-line review budget; establishes an executable build and real PostgreSQL migration path; keeps infrastructure decisions reversible; avoids premature security, caching, and messaging coupling.
   - Cons: Delivers no user-visible shortening behavior; can become inert scaffolding unless startup, database connectivity, and migration application are explicit acceptance criteria.
   - Effort: Medium

2. **Foundation plus minimal PostgreSQL vertical slice** — Add a `ShortLink` feature with a PostgreSQL schema, URL validation policy, code generation, `POST` link creation, and `GET` redirect behavior on top of the foundation.
   - Pros: Produces an immediately demonstrable capability; exercises the intended feature/domain/application/infrastructure boundaries; provides a stronger end-to-end product signal.
   - Cons: Likely exceeds the 400-line review budget once build, container setup, migration, DTOs, persistence, error handling, and integration tests are included; forces premature decisions about code uniqueness, URL policy, redirect status, expiration, ownership, and error contracts; makes the first change harder to review and rollback.
   - Effort: High

### Recommendation
Choose **foundation-only** as the first autonomous change. Its reviewable boundary is: a fresh checkout can start PostgreSQL, build with the Maven wrapper, boot Spring Boot, apply Flyway successfully, and expose a health/readiness signal that proves the application reaches its database. Keep the dependency set limited to what this boundary needs; do not add JWT, Kafka, Redis, or fake empty feature packages. Establish the feature-first convention through the root package and first real feature rather than creating global layers or placeholder domains. The POST/redirect slice should be a separate change after the foundation (and, per the approved sequence, after User/Profile if that ordering remains authoritative).

### Risks
- A foundation change without business behavior may be perceived as low value; the database-backed smoke boundary must therefore be mandatory and independently verifiable.
- PostgreSQL credentials, profiles, and container readiness can make local verification flaky; use environment variables, health checks, and deterministic Flyway startup ordering.
- The project currently has no executable test command, so this exploration cannot prove implementation behavior; the change must create and then use the planned Maven verification path rather than claiming pre-existing tests pass.
- Adding the vertical slice now would create more than one architectural decision cluster and is likely to breach the 400-line review budget.

### Ready for Proposal
Yes. Proceed to `sdd-propose` for `bootstrap-backend-foundation`, with foundation-only scope, an explicit 400-line budget forecast, and a verification boundary covering build, PostgreSQL readiness, Spring startup, and Flyway migration application.
