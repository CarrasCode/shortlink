# Apply Progress: Bootstrap Backend Foundation

## Status
- Standard mode (`strict_tdd: false`); no test runner existed at the start of implementation.
- Corrective scope: maintainer-authorized retry, attempt `sha256:0186c7cbad46bbb6fa7a4f6e9d97b17f3a24f5166757dde5135c3647d469867a`, work unit `pr1-artifact-coherence`.
- Delivery: auto-chain, stacked-to-main. The original 400-line target became a per-PR review budget after the 470–590 authored-line total forecast triggered stacked-to-main; proposal/spec/design requirements were not rewritten.
- Base: `main` at `68e9b2c`; PR 1 branch: `chore/bootstrap-build-wrapper`.
- Scope guard: PR 1 temporarily skips Spring Boot repackage; PR 2 must enable it when `ShortLinkApplication` is introduced. No runtime sources or future-slice artifacts are added here.

## Completed Tasks (cumulative)
- [x] 1.1 Initialize local Git and `main` baseline.
- [ ] 1.2 Create all three RED boundary scripts; wrapper RED evidence exists in PR 1, while Compose/Testcontainers RED scripts remain pending.
- [x] 2.1 Create Java 21/Spring Boot 3.5.9 Maven build and Maven Wrapper 3.3.4 pinned to Maven 3.9.11.
- [x] 2.2 Run wrapper boundary and Java 21 version probes with exact bounded evidence below.
- [ ] 3.1 Create runtime foundation sources, migration, Compose, safe environment example, and `.gitignore` updates.
- [ ] 3.2 Create the database-backed integration smoke test and first positive proof.
- [ ] 4.1 Extend failure hardening for configuration, migration, PostgreSQL, and Docker/Testcontainers failures.
- [ ] 4.2 Re-run all applicable threat probes and final verification.

## Work Unit Evidence
| Evidence | Exact command / result |
|---|---|
| Focused test | `./scripts/red-wrapper-boundary.sh` → exit `0`; stdout: `Wrapper boundary passed.` |
| Runtime harness | `JAVA_HOME=/tmp/opencode/jdk-21.0.12+8 ./mvnw -version` from checkout root → exit `0`; reports Apache Maven `3.9.11` and Java `21.0.12`. |
| Bad-mode probe | `JAVA_HOME=/tmp/opencode/jdk-21.0.12+8 ./mvnw --definitely-invalid-wrapper-mode -version` → exit `1`; `Unable to parse command line options: Unrecognized option: --definitely-invalid-wrapper-mode`; Maven usage follows. No application/data path is launched. |
| Unsupported-Java probe | `./mvnw -version` with detected Java `17.0.19` → exit `1`; `Maven Wrapper: Java 21 is required (detected 17).` |
| Permission probe | In a temporary copy, `(cd <temp> && ./mvnw -version)` after `chmod 0644 mvnw` → exit `126`; shell reports `./mvnw: Permission denied`. The repository wrapper mode is unchanged. |
| Download-failure probe | In a temporary copy with the Maven distribution URL replaced by `https://invalid.maven.example.invalid`, `JAVA_HOME=/tmp/opencode/jdk-21.0.12+8 ./mvnw -version` → exit `1`; `java.net.UnknownHostException: invalid.maven.example.invalid` from `DefaultDownloader`. |
| Generated-output cleanup | Added standard `/target/` to `.gitignore`, removed generated `target/`; `git status --short --untracked-files=all` no longer lists any `target/` path. |
| Rollback boundary | Revert `pom.xml`, `.mvn/wrapper/`, `mvnw`, `mvnw.cmd`, `scripts/red-wrapper-boundary.sh`, and the PR 1 `.gitignore` `/target/` rule. No runtime/application files are included. |

## Scope Boundary
PR 1 contains only the Maven/build wrapper foundation plus its artifact-coherence correction. PR 2 remains responsible for application sources, resources, Compose, database, and first positive smoke proof; PR 3 remains responsible for failure hardening and final verification.

## Deviations from Design
None — implementation behavior matches the PR 1 build/wrapper boundary. The correction only makes evidence, cumulative task state, rollback scope, review-budget routing, and generated-output hygiene explicit.

## Issues Found
Verification evidence pending refresh after the PR 1 repackage skip edit: rerun `JAVA_HOME=/tmp/opencode/jdk-21.0.12+8 ./mvnw -q -DskipTests verify` and record its exact result here.

## Remaining Tasks
- [ ] 1.2 Complete Compose and Testcontainers RED boundary scripts/evidence.
- [ ] 3.1–3.2 Implement and prove the PR 2 runtime foundation.
- [ ] 4.1–4.2 Implement failure hardening and final verification.

## Completion
3/8 tasks complete. PR 1 is complete; tasks remain for PR 2 and PR 3.

## Next Routing
`next_recommended: sdd-apply` for PR 2 (`pr2-runtime-foundation`), not verify because tasks remain pending.
