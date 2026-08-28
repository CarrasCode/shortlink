# SSH Production Deployment: Final Delivery

## Current Production Reconciliation

The latest successful production deployment established application revision `199bc2bbb6007e7b7a9f67304be594e4153b46d8` as active and retained `f5266f4bdeb0dc813db9dffbd1a78203a730d68e` as the previous application release for rollback. The repository was clean before and after deployment.

`deploy/production/deploy.sh deploy` passed preflight, frontend and backend builds, the PostgreSQL backup and isolated restore gate, activation, and service health. The remote backend build used `-DskipTests`; no backend test result is attributed to this deployment.

## Current Release And Rollback

| Item | Reconciled state |
|---|---|
| Active application release | `199bc2bbb6007e7b7a9f67304be594e4153b46d8` |
| Retained previous release | `f5266f4bdeb0dc813db9dffbd1a78203a730d68e` |
| Deploy command | `deploy/production/deploy.sh deploy` |
| Rollback command | `deploy/production/deploy.sh rollback` |
| Rollback boundary | Application images only; PostgreSQL data and Flyway migrations are not rolled back |

## Current Deployment Evidence

| Scope | Evidence | Result |
|---|---|---|
| Deployment workflow | `deploy/production/deploy.sh deploy` | PASS: preflight, builds, backup, isolated restore, activation, and health |
| Backend build | Remote build with `-DskipTests` | PASS: build only; backend tests were skipped |
| Public application | `https://curtu.link/` | PASS: HTTP `200` |
| Public health | `https://curtu.link/health` | PASS: HTTP `200` |
| Privacy policy | `https://curtu.link/app/privacidad` | PASS: HTTP `200`; anonymous access without login or redirect |
| Privacy policy content | Rendered policy | PASS: references Contabo, Google Web Risk, Fastmail, and `soporte@curtu.link` |
| Browser console | Anonymous refresh request | WARN: HTTP `401`; non-blocking |
| Repository state | Before and after deployment | PASS: clean |

## Previous Reconciliation Evidence

The read-only reconciliation on 2026-08-26 established revision `f5266f4bdeb0dc813db9dffbd1a78203a730d68e` as active and `d4574c5f077c5425aea826b70af46a0a0f65506d` as retained. The running images matched manifest SHA-256 `a05934ba5a6b149afb3e380594a1517ce8254e404654241bc9a93a3462348085`: frontend image `sha256:95657d517e1a1c966a9cb210eb9d3626ff0c7828abb447e8af0911c5a9fa8d50` and backend image `sha256:21f3f4c897aac8b3c8e0498857edb0b6338e34cf78cfe81e71b5270be6de3106`. The retained release manifest SHA-256 was `138e83f0710dc2c0c3977c4a9c8727ded155740093d331ff49eef6a6a8610071`. These identities are historical and are not attributed to the current release.

That reconciliation did not redeploy the application or rerun application tests, builds, or public checks. It also did not inspect protected environment values, so it did not establish whether the configuration-gated country analytics capability was enabled in production.

## Original Deployment Outcome

The original production delivery activated revision `30eb965932add5988e93164e28364d5f9a39e46a` (`feat(repo): add SSH production deployment workflow`) and retained `87a9bae2c2cd252ca730a242194aaa093fdc7c8f` as its previous release. Shared Caddy terminated TLS and routed the public origin through `shortlink-edge`; the frontend, backend, and PostgreSQL services were healthy and ran the image IDs recorded in that release's active manifest.

Public checks returned HTTP `200` with valid TLS for `https://curtu.link/` and `https://curtu.link/health`. The browser rendered the application. An anonymous request to `/api/v1/auth/refresh` returned the expected `401` and appeared as a console error; this is a non-blocking follow-up, not a production failure.

The deployment retains manifest-bound image IDs and validates the running containers against them. Before activation, it created a mode-`0600` PostgreSQL backup on the same VPS and restored it into an isolated database. This protects the activation path but is NOT disaster recovery because VPS loss can remove both the database and its backup.

## Original Verification Evidence

The following results belong to the original production delivery. They were not rerun during the 2026-08-26 reconciliation and are not attributed to the latest deployment, whose remote backend build skipped tests.

| Scope | Command or evidence | Result |
|---|---|---|
| Backend, Java 21 | `(cd backend && ./mvnw verify)` | PASS: 120/120 |
| Frontend, Node `24.19.0` | `(cd frontend && npm test -- --watch=false)` | PASS: 149/149 |
| Frontend production build | `(cd frontend && npm run build)` | PASS |
| Production runtime contract | `bash deploy/production/test-runtime-contract.sh` | PASS |
| SSH deployment workflow | `bash deploy/production/test-deployment-workflow.sh` | PASS |
| Exact local production Docker builds | Frontend and backend production definitions at initial deployment revision `30eb965` | PASS: both images carried the expected revision labels |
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

## Original Completed Work

- Activated exact revision `30eb965932add5988e93164e28364d5f9a39e46a` and retained its previous application release.
- Verified shared Caddy, TLS, `shortlink-edge`, manifest-bound containers, PostgreSQL, SES SMTP, reputation enforcement, public health, and browser rendering at the original production delivery.
- Proved a same-VPS backup restore before activation and preserved application-only rollback.

## Next Action

Deliver encrypted off-server PostgreSQL backups with automated retention and a documented restore verification while preserving the current same-VPS pre-activation gate.
