# SSH Production Deployment: Final Delivery

## Outcome

ShortLink is live on Contabo at exact revision `30eb965932add5988e93164e28364d5f9a39e46a` (`feat(repo): add SSH production deployment workflow`). Shared Caddy terminates TLS and routes the public origin through `shortlink-edge`. The frontend, backend, and PostgreSQL services are healthy and run the image IDs recorded in the active release manifest.

Public checks returned HTTP `200` with valid TLS for `https://curtu.link/` and `https://curtu.link/health`. The browser rendered the application. An anonymous request to `/api/v1/auth/refresh` returned the expected `401` and appeared as a console error; this is a non-blocking follow-up, not a production failure.

## Release And Rollback

| Item | Recorded state |
|---|---|
| Active application release | `30eb965932add5988e93164e28364d5f9a39e46a` |
| Retained previous release | `87a9bae2c2cd252ca730a242194aaa093fdc7c8f` |
| Deploy command | `deploy/production/deploy.sh deploy` |
| Rollback command | `deploy/production/deploy.sh rollback` |
| Rollback boundary | Application images only; PostgreSQL data and Flyway migrations are not rolled back |

The deployment retains manifest-bound image IDs and validates the running containers against them. Before activation, it created a mode-`0600` PostgreSQL backup on the same VPS and restored it into an isolated database. This protects the activation path but is NOT disaster recovery because VPS loss can remove both the database and its backup.

## Verification Evidence

| Scope | Command or evidence | Result |
|---|---|---|
| Backend, Java 21 | `(cd backend && ./mvnw verify)` | PASS: 120/120 |
| Frontend, Node `24.19.0` | `(cd frontend && npm test -- --watch=false)` | PASS: 149/149 |
| Frontend production build | `(cd frontend && npm run build)` | PASS |
| Production runtime contract | `bash deploy/production/test-runtime-contract.sh` | PASS |
| SSH deployment workflow | `bash deploy/production/test-deployment-workflow.sh` | PASS |
| Exact local production Docker builds | Frontend and backend production definitions at the active revision | PASS: both images carried the expected revision labels |
| Remote activation | `deploy/production/deploy.sh deploy` | PASS: deployment state, release manifest, service health, and running image bindings matched |
| Public origin | `https://curtu.link/` and `https://curtu.link/health` | PASS: HTTP `200` with valid TLS |
| Browser rendering | Public page and browser console | PASS; expected anonymous refresh `401` remains a non-blocking console follow-up |

## SMTP Evidence And Intended Configuration

The original production delivery verified SES SMTP. The repository's intended SMTP configuration is now Resend through the existing Spring Mail adapter: `smtp.resend.com`, port `587`, username `resend`, and a Resend API key supplied as the protected runtime password. The 2026-08-26 reconciliation did not inspect protected SMTP values, so it does not establish Resend as the active production provider at that date.

## Original Decisions And Scope

- The original production delivery used SES without storing credentials in repository documentation.
- Reputation processing runs in `enforce` mode.
- The coupled deployment safety work unit used the explicitly accepted size exception `858`.
- Receipt-driven development remained clone-locally off; ordinary repository policy applied.
- Related repository commits are `146f713` for the production secret contract and `58b5754` for the Angular test compiler setup.
- This delivery did not create a Git remote, publish to GitHub or GHCR, or add fully automated continuous deployment.

## Risks And Remaining Work

- Add encrypted off-server PostgreSQL backups, automated retention, and recurring restore evidence.
- Define monitoring and alerting for application, database, TLS, SMTP, reputation, backup, and deployment health.
- Define an image and release pruning policy that preserves the active and previous rollback artifacts.
- Decide whether anonymous refresh failures should remain visible as browser console errors.
- Git remote publication, GHCR image publication, and fully automated continuous deployment remain pending.
- High availability and complete disaster recovery are not claimed.

## Completed Work

- Activated exact revision `30eb965932add5988e93164e28364d5f9a39e46a` and retained the previous application release.
- Verified shared Caddy, TLS, `shortlink-edge`, manifest-bound containers, PostgreSQL, SES SMTP, reputation enforcement, public health, and browser rendering.
- Proved a same-VPS backup restore before activation and preserved application-only rollback.

## Next Action

Deliver encrypted off-server PostgreSQL backups with automated retention and a documented restore verification while preserving the current same-VPS pre-activation gate.
