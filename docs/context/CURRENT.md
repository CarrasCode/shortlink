# Current Repository State

Last updated: 2026-08-18

- Completed change: [`bootstrap-backend-foundation`](../../openspec/changes/bootstrap-backend-foundation/proposal.md); formally verified and archived in Engram.
- Final delivery record: [`failure-hardening-final-verification.md`](handoffs/bootstrap-backend-foundation/failure-hardening-final-verification.md)
- Verification verdict: PASS WITH WARNINGS; 8/8 tasks, 5/5 requirements, 11/11 scenarios, 0 blockers, and 0 CRITICAL findings.
- Evidence revision: `sha256:a5b8be5318b7f49275d0a5e48e1d6d4436833538739f7bf1d6d769b5b31fff2d`.
- Repository state: the Spring Boot application and backend verification scripts live under `backend/`, root Compose remains shared orchestration, backend-only GitHub Actions CI is implemented, and `frontend/` contains the standalone Angular foundation with routing, SCSS, npm, Vitest, a pinned Node.js 24.19.0 runtime, and dedicated CI.
- Current phase: specification and implementation of the first business vertical is the next bounded roadmap item; its capability ordering and behavior remain decision gaps.

## Next Sequence

1. Specify the first business vertical, resolving only the business decisions required for that bounded slice.
2. Implement the specified vertical with feature boundaries and ArchUnit coverage.

Add Redis caching, Kafka events, or Mailpit-backed identity/email infrastructure only in a vertical that contains consuming behavior.

`CURRENT.md` is only a pointer. If it conflicts with repository code, executable evidence, or an applicable OpenSpec change, follow the higher source of truth and repair this file.
