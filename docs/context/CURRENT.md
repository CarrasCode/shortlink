# Current Repository State

Last updated: 2026-08-19

- Architecture decision: the [single-origin CloudFront gateway](../architecture/single-origin-cloudfront-gateway.md) replaces the uncommitted split-origin candidate. The browser-visible production origin is only `https://curtu.link`.
- Application compatibility: the existing relative `/api/v1/links` request and current-origin public-link construction are already topology-compatible and verified product behavior; no split-origin runtime configuration or production CORS remains in the worktree.
- Delivery baseline: the Angular journey was completed through `7409570`; repository-owned, CI-backed full-stack Playwright E2E was added in `b817e7d`.
- Repository state: local `main` contains `402437a feat(backend): add user identity and link ownership` and `aab9a72 test(frontend-create-link): stabilize API response capture`. The commits are local; no push, PR, public availability, or shipment is claimed.
- Identity and ownership: the backend implements normalized unique email registration, mandatory verification and resend, recovery/reset, verified login, JWT access/refresh in HttpOnly cookies, CSRF, refresh rotation and reuse detection, global logout/recovery revocation, PostgreSQL-backed abuse controls, and generic Problem Details with `traceId`. Anonymous creation remains available; authenticated creation stores the owner UUID, historical links remain unowned and unclaimable, and public redirects remain anonymous.
- Verification evidence: Engram change `add-user-identity-and-link-ownership` is archived at #4078 with final independent status PASS WITH WARNINGS, evidence `sha256:c382e4700d83cd6202dfb6d810754b4dae375341f62101f431590d28e2eb32ac`. Results are 8/8 requirements, 15/15 scenarios, 9/9 tasks, focused 15, test/verify 20, E2E 2, with Compose and diff checks passing. Warnings are limited to the maintainer-accepted Standard-mode absence of pre-edit RED chronology for ownership task 3.1 and no configured coverage tooling or threshold.
- Client and email boundary: identity delivery is backend API only. Angular still provides only the anonymous create-link UI. Registration, login, verification, recovery, logout, dashboard, and owner-management UI remain unimplemented. Email delivery supports logging and configurable SMTP ports; production SES delivery is not implemented.
- Approved production direction: CloudFront is the single gateway at `https://curtu.link`; private S3 serves Angular/static paths, while `/api/**` and root eight-character short-code paths reach the VPS through a protected custom origin and Caddy. PostgreSQL remains on the VPS, encrypted off-server backups use Amazon S3, future production email uses Amazon SES, and Route 53 is optional.
- Deployment state: not implemented. Redis, single-broker Kafka KRaft, Prometheus/Grafana, versioned image delivery through GitHub Actions/GHCR, and repository-owned production deployment configuration remain future bounded work.
- Topology state: the existing application is compatible; production infrastructure, DNS, certificates, CloudFront behaviors, private S3 origin access, Caddy origin protection, and public availability remain unimplemented.
- Current phase: backend identity and ownership assignment are complete. User-approved roadmap priority places user-facing product work before infrastructure, starting with the Angular authentication journey and then owner link management/listing.

## Next Sequence

1. Implement the Angular registration, login, verification, recovery, and logout journey against the delivered backend API.
2. Implement owner link management and listing as a separate bounded vertical. Historical links remain unowned and unclaimable unless a later explicit change decides otherwise.
3. Consider custom aliases in a later bounded change with topology review because current root routing assumes exactly eight-character codes.
4. Deliver analytics/statistics, then administration/roles, each with explicit privacy, retention, moderation, and audit decisions.
5. Deliver production infrastructure and product deployment through bounded slices that preserve the approved [single-origin CloudFront gateway](../architecture/single-origin-cloudfront-gateway.md).

Still deferred are owner CRUD/listing/claiming, aliases, custom expiry/deletion semantics, analytics/privacy/retention, administration rules, production email, OpenAPI, Redis/Kafka, observability, backups/image delivery, and production deployment. Avoid Kubernetes and initially avoid managed RDS, ElastiCache, and MSK. Add deferred infrastructure only through bounded work with explicit requirements and consuming behavior.

`CURRENT.md` is only a pointer. If it conflicts with repository code, executable evidence, or an applicable OpenSpec change, follow the higher source of truth and repair this file.
