# Backend Foundation Specification

> **Historical layout note:** This completed change artifact documents the pre-relocation root backend layout and remains historical evidence. Formal archival was recorded in Engram; these OpenSpec files remain in place and were not moved to an OpenSpec archive directory. After a later mechanical repository relocation, executable backend paths live under `backend/`; current backend commands run from that directory, for example `(cd backend && ./mvnw verify)`. This note does not rewrite the original acceptance criteria or make the relocation part of this completed change.

## Purpose

Provide a runnable Java 21/Spring Boot 3 foundation that can be verified from a fresh checkout, connect to a development PostgreSQL instance, apply a deterministic Flyway V1 migration, and expose database-backed health and readiness.

## Requirements

### Requirement: Executable Java and Maven foundation

The project MUST provide a minimal Spring Boot 3 application targeting Java 21, a Maven build, and an executable Maven Wrapper. The verification command MUST be usable from a fresh checkout without requiring a separately installed Maven executable.

#### Scenario: Fresh checkout verification

- GIVEN a fresh checkout with Java 21 and dependency network access
- WHEN `./mvnw verify` is executed
- THEN the wrapper resolves the build and verification completes successfully
- AND the application is buildable without business feature modules

#### Scenario: Unsupported Java runtime

- GIVEN a runtime that does not satisfy the Java 21 requirement
- WHEN the build or application is started
- THEN it fails clearly rather than reporting a successful foundation run

### Requirement: PostgreSQL development readiness and safe configuration

The project MUST provide a reproducible local PostgreSQL development dependency with an observable readiness condition. Database connection settings MUST be supplied through environment-driven values or explicitly safe local defaults, and committed files MUST NOT contain real credentials.

#### Scenario: Development database becomes available

- GIVEN the development dependency is started with example or locally supplied values
- WHEN PostgreSQL accepts connections and the application starts
- THEN the application connects using those values
- AND readiness is not reported before the database is available

#### Scenario: Missing or invalid database configuration

- GIVEN required connection values are missing or invalid
- WHEN startup or verification is attempted
- THEN the application does not report readiness
- AND the failure is diagnosable without exposing a real secret

### Requirement: Deterministic Flyway V1 history

The application MUST apply a versioned Flyway V1 bootstrap migration before becoming ready. Equivalent empty databases MUST receive the same ordered V1 history, and rerunning the application MUST NOT create duplicate migration history.

#### Scenario: V1 applies to an empty database

- GIVEN an empty reachable PostgreSQL database
- WHEN the application completes startup
- THEN V1 is recorded as successfully applied
- AND the application becomes eligible for readiness only after migration completion

#### Scenario: Restart after V1

- GIVEN a database with a successful V1 history
- WHEN the application is restarted
- THEN the existing migration remains valid and no duplicate V1 history is created

#### Scenario: Migration failure

- GIVEN V1 cannot be applied
- WHEN startup or verification runs
- THEN it fails and the application does not report database-backed readiness

### Requirement: Database-backed Spring health and readiness

The Spring health boundary MUST expose health and readiness signals that reflect both database reachability and successful migration. A database failure MUST be observable as unhealthy or not ready, not as a successful service state.

#### Scenario: Healthy database

- GIVEN PostgreSQL is reachable and V1 has succeeded
- WHEN health and readiness are queried
- THEN the database health is UP and the readiness signal is successful

#### Scenario: Database becomes unavailable

- GIVEN the application was healthy and PostgreSQL becomes unreachable
- WHEN health and readiness are queried
- THEN the database health is DOWN and readiness is not successful

### Requirement: Build-created verification

The build MUST execute an automated smoke verification that proves PostgreSQL reachability, V1 application, and database-backed health/readiness through the verification path created by this change.

#### Scenario: Verification with PostgreSQL available

- GIVEN PostgreSQL is ready and configuration is supplied safely
- WHEN `./mvnw verify` runs
- THEN the smoke verification passes only after connectivity, migration, health, and readiness are confirmed

#### Scenario: Verification without PostgreSQL

- GIVEN PostgreSQL is unavailable
- WHEN `./mvnw verify` runs
- THEN verification fails non-zero and MUST NOT produce a false passing result

## Explicitly Out of Scope

This capability MUST NOT define business endpoints, URL shortening, JWT or Spring Security, Redis, Kafka, Angular, OpenAPI, domain entities, or placeholder feature modules.
