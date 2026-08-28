# VPS-Only Caddy Gateway

This file keeps its historical filename to preserve reviewable link continuity. This content is the sole canonical initial-production topology; the former CloudFront design is superseded.

Status: deployed on Contabo at application revision `f5266f4bdeb0dc813db9dffbd1a78203a730d68e`, as established by the 2026-08-26 read-only production reconciliation. Shared-Caddy ingress, TLS, dedicated-network routing, application rollback, and the pre-activation restore gate are operating. Off-server backup, automated retention, monitoring, and high availability remain pending.

## Outcome

- Existing Dockerized Caddy on the shared VPS is the only public listener on ports 80 and 443.
- Caddy serves or proxies ShortLink through a dedicated Docker network; ShortLink containers do not become independent public listeners.
- Angular uses relative API requests and current-origin links, preserving same-origin browser behavior without production CORS configuration.
- Spring Boot resolves links and PostgreSQL remains the source of truth. Caddy never owns identifier mappings.
- CloudFront, private S3 frontend hosting, and Route 53 are deferred scale options, not initial requirements.

## Request Contract

| Request | Application owner |
|---|---|
| `GET /` and frontend assets | Angular production container behind Caddy |
| `/app/**` | Angular client routes behind Caddy |
| `/api/**` | Spring Boot through Caddy |
| `GET /r/{alias}` | Spring Boot alias resolution and external `302` |
| `GET /{code}` | Spring Boot exact eight-character code resolution and external `302` |

Generated codes remain exactly eight Base62 characters. Aliases retain the reserved `/r/{alias}` namespace, and Angular pages stay under `/app/**`. Variable-length root codes or new root namespaces require topology review.

## Trust Boundaries

Caddy forwards dynamic requests across `shortlink-edge`, and PostgreSQL remains private. Deployed evidence covers host handling, TLS, trusted proxy behavior, and private container routing without placing secrets in source control. Security headers, request limits, and direct-backend denial remain separate evidence gaps.

The delivered Spring boundary accepts one normalized IPv4 or IPv6 client address only from configured direct Caddy peers. It fails closed for untrusted peers and malformed, hostname, multi-hop, or zone-scoped input. Local Caddy-to-Spring evidence passed 8/8 scenarios; production activation also verified `shortlink-edge`, service health, and manifest-bound running images.

## Delivery Slices

1. **PR1, delivered locally:** frontend and backend images, production Compose, secret gate, release and backup/restore schemas, and runtime contract tests. Independent SDD verification passed with warnings, 0 critical findings, backend 69/69, frontend 74/74, and both Docker builds successful.
2. **Ingress and recovery, completed:** shared Caddy and ShortLink communicate through `shortlink-edge`; deployment retains manifest-bound releases, proves an isolated database restore, and supports application-only rollback.
3. **Initial production activation, completed:** revision `30eb965932add5988e93164e28364d5f9a39e46a` was activated with valid TLS and HTTP `200` responses from `/` and `/health`. The current active revision is recorded in the status above.

## Backup And Recovery

Each deployment creates a mode-`0600` PostgreSQL backup on the same VPS and proves it through an isolated restore before activation. This is an activation safety gate, not disaster recovery: VPS loss can remove both the database and backup.

Encrypted off-server storage remains the approved direction. Its provider, retention automation, and recurring restore schedule must be finalized before it can support a disaster-recovery claim. No off-server bucket or IAM policy is claimed.

The deployment may use `/srv/shortlink` on the VPS. VPS-local Caddy Git and private receipts are accepted single-host loss risks. This topology makes no high-availability or complete-disaster-recovery claim.

## Analytics Release Gates

The active application revision contains the country analytics capability, but repository evidence does not establish production enablement. The tracked default is disabled, and enablement still requires legal/privacy validation, assigned GeoIP ownership and licensing, retention/purge monitoring, freshness monitoring, and recovery evidence. The deployed Caddy boundary no longer blocks production availability. Raw IP and User-Agent values must remain transient and must not be persisted, exported, or used as cross-request identifiers.

## Non-Claims

No Git remote, GitHub or GHCR publication, encrypted off-server backup, automated retention, monitoring and alerting, image pruning policy, fully automated continuous deployment, high availability, or complete disaster recovery is claimed. Production secrets exist only outside repository documentation and source control.

## Deferred Scale Options

CloudFront, private S3 static hosting, and Route 53 may be reconsidered only through a future bounded architecture change. They are not dependencies for PR2 or PR3.
