# Current Repository State

Last updated: 2026-08-20

- Architecture decision: the [single-origin CloudFront gateway](../architecture/single-origin-cloudfront-gateway.md) replaces the uncommitted split-origin candidate. The browser-visible production origin is only `https://curtu.link`.
- Application compatibility: the existing relative `/api/v1/links` request and current-origin public-link construction are already topology-compatible and verified product behavior; no split-origin runtime configuration or production CORS remains in the worktree.
- Delivery baseline: the anonymous Angular create-link journey was completed through `7409570`; repository-owned, CI-backed full-stack Playwright E2E was added in `b817e7d`. The Angular authentication journey was then delivered across PR1-PR6 and completed at local HEAD `ff7b89f`.
- Repository state: local `main` ends at `ff7b89f test(frontend-create-link): stabilize persistence response capture`. The delivery chain is PR1 `53808e2`, PR2A `1d1c4af`, PR2B1 `7cf6ec1`, PR2B2 `ddcefad`, PR3 `82c3519`, PR4 `384524d`, PR5 `d49b4dd`, and PR6 `ff7b89f`. The commits remain local; no push, remote PR, public availability, or shipment is claimed.
- Identity and ownership: the backend implements normalized unique email registration, mandatory verification and resend, recovery/reset, verified login, JWT access/refresh in HttpOnly cookies, CSRF, refresh rotation and reuse detection, global logout/recovery revocation, PostgreSQL-backed abuse controls, and generic Problem Details with `traceId`. Anonymous creation remains available; authenticated creation stores the owner UUID, historical links remain unowned and unclaimable, and public redirects remain anonymous.
- Client authentication: Angular implements registration, login, manual verification token entry, resend, recovery, manual reset token entry, session bootstrap, cross-tab synchronization, security/revocation transition, and bounded confirmed or degraded logout. The browser-visible session is intentionally binary, `anonymous | active`; no `/me`, profile, dashboard, or owner-management UI was added. Access and refresh cookies remain HttpOnly, XSRF is supported, and JWTs and tokens are not persisted in browser storage. Anonymous creation and public redirects remain preserved.
- Verification evidence: `add-angular-authentication-journey` has final independent status PASS WITH WARNINGS at Engram #4112 and is archived at #4190. Frontend tests passed 57/57, the production build passed, Playwright passed 4/4, and the change satisfied 7/7 requirements, 7/7 scenarios, and 15/15 tasks. Receipt-driven review was disabled. Warnings are the absence of configured coverage tooling or a threshold and existing non-fatal npm configuration warnings.
- Email boundary: local full-stack Playwright uses ephemeral JWT keys and isolated test email-log delivery. Application email delivery supports logging and configurable SMTP ports; production SES delivery is not implemented.
- Approved production direction: CloudFront is the single gateway at `https://curtu.link`; private S3 serves Angular/static paths, while `/api/**` and root eight-character short-code paths reach the VPS through a protected custom origin and Caddy. PostgreSQL remains on the VPS, encrypted off-server backups use Amazon S3, future production email uses Amazon SES, and Route 53 is optional.
- Deployment state: not implemented. Redis, single-broker Kafka KRaft, Prometheus/Grafana, versioned image delivery through GitHub Actions/GHCR, and repository-owned production deployment configuration remain future bounded work.
- Topology state: the existing application is compatible; production infrastructure, DNS, certificates, CloudFront behaviors, private S3 origin access, Caddy origin protection, and public availability remain unimplemented.
- Current phase: backend identity and ownership assignment plus the Angular authentication journey are complete locally. Owner link management/listing is the next bounded product vertical.

## Next Sequence

1. Implement owner link management and listing as a separate bounded vertical. Historical links remain unowned and unclaimable unless a later explicit change decides otherwise.
2. Consider custom aliases in a later bounded change with topology review because current root routing assumes exactly eight-character codes.
3. Deliver analytics/statistics, then administration/roles, each with explicit privacy, retention, moderation, and audit decisions.
4. Deliver production infrastructure and product deployment through bounded slices that preserve the approved [single-origin CloudFront gateway](../architecture/single-origin-cloudfront-gateway.md).

Still deferred are owner CRUD/listing/claiming, aliases, custom expiry/deletion semantics, analytics/privacy/retention, administration rules, production email, OpenAPI, Redis/Kafka, observability, backups/image delivery, and production deployment. Avoid Kubernetes and initially avoid managed RDS, ElastiCache, and MSK. Add deferred infrastructure only through bounded work with explicit requirements and consuming behavior.

`CURRENT.md` is only a pointer. If it conflicts with repository code, executable evidence, or an applicable OpenSpec change, follow the higher source of truth and repair this file.
