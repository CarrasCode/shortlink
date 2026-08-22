# VPS-Only Caddy Gateway

This file keeps its historical filename to preserve reviewable link continuity. This content is the sole canonical initial-production topology; the former CloudFront design is superseded.

Status: approved direction, not a deployed service. Production runtime contracts are delivered locally, but shared-Caddy ingress, recovery integration, DNS/TLS, secrets, backups, deployment, and monitoring remain pending.

## Outcome

- Existing Dockerized Caddy on the shared VPS is the only planned public listener on ports 80 and 443.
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

Caddy must forward dynamic requests only across the dedicated network. PostgreSQL must remain private. Production configuration must define host handling, TLS, security headers, request limits, trusted proxy behavior, and direct-backend denial without placing secrets in source control.

The delivered Spring boundary accepts one normalized IPv4 or IPv6 client address only from configured direct Caddy peers. It fails closed for untrusted peers and malformed, hostname, multi-hop, or zone-scoped input. Local Caddy-to-Spring evidence passed 8/8 scenarios, but it does not prove deployed ingress controls.

## Delivery Slices

1. **PR1, delivered locally:** frontend and backend images, production Compose, secret gate, release and backup/restore schemas, and runtime contract tests. Independent SDD verification passed with warnings, 0 critical findings, backend 69/69, frontend 74/74, and both Docker builds successful.
2. **PR2, pending:** connect the shared Caddy stack and ShortLink through the dedicated network; add ingress, recovery, rollback, and boundary evidence.
3. **PR3, pending:** finalize deployment documentation and evidence without performing or claiming external deployment.

## Backup And Recovery

Planned PostgreSQL backups use Amazon S3 in Frankfurt with SSE-S3, a daily recovery point objective, 30 daily copies, and 12 monthly copies. A successful restore is a hard pre-production gate, followed by monthly restore exercises. No bucket, IAM policy, backup, or restore evidence exists yet.

The deployment may use `/srv/shortlink` on the VPS. VPS-local Caddy Git and private receipts are accepted single-host loss risks. This topology makes no high-availability or complete-disaster-recovery claim.

## Analytics Release Gates

Country remains disabled. Production and country enablement require legal/privacy validation, assigned GeoIP ownership and licensing, deployed Caddy trust evidence, retention/purge monitoring, freshness monitoring, and recovery evidence. Raw IP and User-Agent values must remain transient and must not be persisted, exported, or used as cross-request identifiers.

## Non-Claims

GitHub publication is complete at <https://github.com/CarrasCode/shortlink>, with public `main` as the canonical development line. Prior private history is archive-only and must not receive new commits or be mirror-pushed.

No S3 resource, IAM policy, DNS/TLS configuration, swap, production secret, backup/restore execution, VPS deployment, monitoring, high availability, or public production service is complete.

## Deferred Scale Options

CloudFront, private S3 static hosting, and Route 53 may be reconsidered only through a future bounded architecture change. They are not dependencies for PR2 or PR3.
