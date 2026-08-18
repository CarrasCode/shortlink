# Current Repository State

Last updated: 2026-08-18

- Architecture decision: the [single-origin CloudFront gateway](../architecture/single-origin-cloudfront-gateway.md) replaces the uncommitted split-origin candidate. The browser-visible production origin is only `https://curtu.link`.
- Application compatibility: the existing relative `/api/v1/links` request and current-origin public-link construction are already topology-compatible and verified product behavior; no split-origin runtime configuration or production CORS remains in the worktree.
- Delivery baseline: the Angular journey was completed through `7409570`; repository-owned, CI-backed full-stack Playwright E2E was added in `b817e7d`.
- Repository state: anonymous creation, public redirect, the Angular create-link journey, focused tests, frontend CI, and full-stack browser E2E are implemented. Frontend coverage measurement is intentionally outside this portfolio's proportional scope.
- Approved production direction: CloudFront is the single gateway at `https://curtu.link`; private S3 serves Angular/static paths, while `/api/**` and root eight-character short-code paths reach the VPS through a protected custom origin and Caddy. PostgreSQL remains on the VPS, encrypted off-server backups use Amazon S3, future production email uses Amazon SES, and Route 53 is optional.
- Deployment state: not implemented. Redis, single-broker Kafka KRaft, Prometheus/Grafana, versioned image delivery through GitHub Actions/GHCR, and repository-owned production deployment configuration remain future bounded work.
- Topology state: the existing application is compatible; production infrastructure, DNS, certificates, CloudFront behaviors, private S3 origin access, Caddy origin protection, and public availability remain unimplemented.
- Current phase: single-origin production gateway design approved; bounded infrastructure delivery is next. No active SDD change or next product vertical is selected.

## Next Sequence

1. Design one bounded infrastructure slice from the [single-origin CloudFront gateway](../architecture/single-origin-cloudfront-gateway.md), turning its behavior ordering and origin trust boundary into reviewable deployment configuration without provisioning during design.
2. Implement provisioning only through a later separately authorized slice. Public short-link requests must pass through Caddy to Spring Boot, which resolves PostgreSQL state and returns the external `302`; Caddy must not own code-to-destination mappings.
3. Select a product vertical only after the deployment slice, then resolve the business choices required for that vertical before implementation.

Avoid Kubernetes and initially avoid managed RDS, ElastiCache, and MSK. Add Redis, Kafka, JWT/security, production email, OpenAPI, or observability only in bounded work with explicit requirements and consuming behavior.

`CURRENT.md` is only a pointer. If it conflicts with repository code, executable evidence, or an applicable OpenSpec change, follow the higher source of truth and repair this file.
