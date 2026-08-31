# Production Edge Gateway

ShortLink uses a VPS-only, single-origin production topology. A shared Dockerized Caddy instance is the only public listener on ports 80 and 443. The Angular frontend, Spring Boot backend, and PostgreSQL database do not expose independent public ports.

## Topology

```mermaid
flowchart LR
    client[Browser] -->|HTTPS| caddy[Caddy]
    caddy -->|frontend routes| frontend[Angular container]
    caddy -->|API and redirects| backend[Spring Boot container]
    backend --> postgres[(PostgreSQL)]
    backend -.-> webrisk[Google Web Risk]
    backend -.-> smtp[SMTP provider]
```

Caddy reaches frontend and backend services through the external `shortlink-edge` Docker network. The backend and PostgreSQL also share an internal network; PostgreSQL is not attached to the edge network. Angular uses relative API requests and current-origin links, so production browser traffic remains same-origin without a CORS dependency.

## Request Routing

| Request                                               | Application owner                                                    |
| ----------------------------------------------------- | -------------------------------------------------------------------- |
| `GET /`, `/dashboard`, `/app/**`, and frontend assets | Angular production container behind Caddy                            |
| `/api/**`                                             | Spring Boot through Caddy                                            |
| `GET /r/{alias}`                                      | Spring Boot alias resolution and external `302`                      |
| `GET /{code}`                                         | Spring Boot exact eight-character code resolution and external `302` |

Angular defines the create-link page at `/`, the owner dashboard at `/dashboard`, and authentication and privacy pages under `/app/**`. Its production Nginx container serves existing assets and falls back to `index.html` for client-side routes. Generated codes remain exactly eight Base62 characters, and aliases retain the reserved `/r/{alias}` namespace. Variable-length root codes or new root namespaces require an explicit edge-routing review. Spring Boot owns link lookup and returns the external redirect; Caddy does not store or duplicate identifier mappings.

## Trust Boundaries

Caddy is the trust boundary for forwarded client metadata. Spring Boot accepts one normalized IPv4 or IPv6 client address only from configured direct Caddy peers and fails closed for untrusted peers and malformed, hostname, multi-hop, or zone-scoped values.

Production configuration is supplied outside source control and validated before application startup. Health endpoints expose no details. Security headers, edge request limits, and independently verified direct-backend denial remain known hardening gaps.

## Backup And Recovery

Each deployment creates a mode-`0600` PostgreSQL custom-format backup on the same VPS, validates it, restores it into an isolated temporary database, and queries that database before activation. This protects deployment activation but not loss of the VPS.

Releases retain content-addressed frontend and backend image identities. Application rollback activates the retained previous images without rebuilding. It does not roll back PostgreSQL data or Flyway migrations. If authoritative deployment-state durability becomes uncertain, operators must gather read-only reconciliation evidence before any further mutation; the exact procedure is in the [production deployment guide](../../deploy/production/README.md).

## Known Limitations

- Backups are not encrypted off-server, automatically retained, or exercised through a recurring recovery schedule.
- Monitoring and alerting are not defined for application, database, TLS, email, reputation, backup, or deployment health.
- Image and release pruning is manual.
- The topology has one VPS and makes no high-availability or complete-disaster-recovery claim.
- Country analytics exists behind configuration but is disabled by default; production enablement is not established by tracked configuration.

## Deferred Scale Options

CloudFront, private S3 static hosting, Route 53, Redis, Kafka, and managed data services are not part of the current topology. They should be introduced only when a concrete scaling or integration requirement justifies their operational cost.
