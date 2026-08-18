# Apply Progress: Bootstrap Backend Foundation

## Status
- Standard mode (`strict_tdd: false`); no test runner existed at the start of implementation.
- Status: implementation complete; the recovered final-hardening candidate passed its runtime harnesses and final Maven verification.
- Delivery: auto-chain, stacked-to-main. The original 400-line target became a per-PR review budget after the 470–590 authored-line total forecast triggered stacked-to-main; proposal/spec/design requirements were not rewritten.
- Base: current `main` at `7fcd30d`; historical PR 1 evidence below remains unchanged.
- Scope guard: the candidate adds only the Compose/Testcontainers failure-hardening harness and its focused test seam. It does not add Angular, CI, ArchUnit, product/frontend modules, or secrets.
- Subsequent relocation: backend assets now live under `backend/`; exact commands and paths below remain historical evidence from the checkout-root layout in which they ran.

## Completed Tasks (cumulative)
- [x] 1.1 Initialize local Git and `main` baseline.
- [x] 1.2 Create and execute all three RED boundary scripts; historical wrapper evidence is retained below, and recovered Compose/Testcontainers evidence passed.
- [x] 2.1 Create Java 21/Spring Boot 3.5.9 Maven build and Maven Wrapper 3.3.4 pinned to Maven 3.9.11.
- [x] 2.2 Run wrapper boundary and Java 21 version probes with exact bounded evidence below.
- [x] 3.1 Create runtime foundation sources, migration, Compose, safe environment example, and `.gitignore` updates. Integrated at `4d0f568` and present on current `main`.
- [x] 3.2 Create the database-backed integration smoke test and first positive proof. Integrated at `4d0f568` and present on current `main`.
- [x] 4.1 Extend failure hardening for configuration, migration, PostgreSQL, and Docker/Testcontainers failures.
- [x] 4.2 Re-run all applicable threat probes and final verification.

## Historical PR 1 Evidence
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

## Recovered Final-Hardening Evidence
| Evidence | Exact command / result |
|---|---|
| Java runtime | `JAVA_HOME=/home/antonio/.jdks/shortlink-21`; Java `21.0.12`. |
| Testcontainers harness | `JAVA_HOME=/home/antonio/.jdks/shortlink-21 ./scripts/red-testcontainers-no-skip.sh` → exit `0` in `16s`; positive baseline passed; impossible PostgreSQL digest produced Docker `404`; fresh forced-failure Surefire report: tests `1`, errors `1`, skipped `0`, failures `0`; causal and arbitrary-failure guards passed. |
| Compose harness | `JAVA_HOME=/home/antonio/.jdks/shortlink-21 ./scripts/red-compose-healthcheck.sh` → exit `0` in `23.030s`; exact source, normalized rendered, and actual-container healthchecks passed; positive build/PostgreSQL/readiness baseline passed; `empty-config`, `invalid-config`, `unavailable-postgres`, and `migration-failure` each exited non-zero with causal evidence, no readiness, and before deadline; cleanup passed. |
| Final verification | `JAVA_HOME=/home/antonio/.jdks/shortlink-21 ./mvnw verify` → exit `0`; tests `3`, failures `0`, errors `0`, skipped `0`; `BUILD SUCCESS`; finished `2026-08-17T23:15:41+02:00`. |
| Scope and hygiene | `git diff --check` passed; intended-scope, obvious-secret, and cleanup checks passed. Five intended paths contain `363` authored changed lines (`+347/-16`), excluding unrelated untracked `.codegraph/.gitignore` (`+5`). No product/frontend modules or secrets were added. |

## Scope Boundary
Historical PR 1 evidence covers only the Maven/build wrapper foundation plus its artifact-coherence correction. The runtime foundation and first positive smoke proof are integrated at `4d0f568`; recovered final-hardening and final verification evidence is recorded separately above.

## Deviations from Design
None recorded for the completed PR 1, runtime-foundation, or recovered final-hardening slices.

## Issues Found
No implementation blocker remains. Formal verification and Engram archival are complete; no commit is claimed here.

## Remaining Tasks
None. All implementation, runtime-proof, formal verification, and Engram archival tasks are complete.

## Completion
8/8 tasks complete. Runtime foundation is integrated at `4d0f568`; recovered failure hardening and final verification passed 5/5 requirements and 11/11 scenarios on evidence revision `sha256:a5b8be5318b7f49275d0a5e48e1d6d4436833538739f7bf1d6d769b5b31fff2d`.

## Next Routing
No further verification or archive action remains. Use [`docs/context/CURRENT.md`](../../../docs/context/CURRENT.md) for current routing; no commit is claimed here.
