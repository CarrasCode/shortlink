# ShortLink Product and Technical Brief

ShortLink is a full-stack URL shortener built to demonstrate production-minded Java backend engineering. It supports anonymous creation, verified-owner workflows, privacy-minimized analytics, and a deployable single-origin web application.

## Product Scope

| Area               | Implemented boundary                                                                                                                                              |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Links              | Anonymous and authenticated creation, persistent redirects, exact eight-character Base62 codes, immutable custom aliases, and creation-time expiration            |
| Identity           | Registration, email verification, recovery, verified login, HttpOnly access and refresh cookies, CSRF protection, token rotation, reuse detection, and revocation |
| Owner management   | Searchable owner inventory, signed keyset cursors, logical deletion, and restoration during a database-enforced 30-day window                                     |
| Analytics          | Owner-only daily and lifetime redirect aggregates, bot classification, and optional country grouping with a five-country visible limit                            |
| Abuse protection   | Separate anonymous IP and authenticated owner/IP creation quotas backed by PostgreSQL                                                                             |
| Destination safety | Asynchronous Google Web Risk review with disabled, observe, and enforce modes                                                                                     |
| Clients            | Angular web application and a Manifest V3 browser extension for anonymous shortening                                                                              |
| Delivery           | Backend, frontend, and browser E2E CI plus production images, secret validation, deployment health gates, and application rollback                                |

## Behavioral Boundaries

- Anonymous links use the configured default lifetime. Verified owners may choose 1, 7, 30, or 90 days, or no expiry. Expired redirects return `410`.
- Generated codes resolve at `/{code}`. Custom aliases use `/r/{alias}`, are case-insensitive for identity, preserve their submitted display form, and are never reassigned.
- Authenticated creation assigns ownership. Historical anonymous links remain unowned and cannot be claimed or managed through owner workflows.
- Deletion is reversible only during the 30-day restoration window. Destination editing and alias mutation are not implemented.
- Creation quotas use fixed UTC windows. Effective IPs are HMAC-pseudonymized before persistence; authenticated requests consume owner and effective-IP quotas atomically.
- Reputation processing defaults to `disabled` in tracked configuration. `observe` and `enforce` require a protected Google Web Risk key. Production monitoring and response procedures remain operational gaps.

## Analytics and Privacy

Analytics count observed active `302` responses, not destination visits. Unowned links and non-`302` outcomes are excluded, and a generated code and its alias share one aggregate history.

Owners receive daily UTC detail for the retained twelve-month window and a cumulative lifetime total. Country output retains up to the five most visited resolved countries and groups only the remaining resolved countries as `Other`; unresolved locations are reported separately as `Unknown`. Bot output distinguishes identified bots from traffic not identified as bot traffic; it does not infer that a visitor is human.

IP addresses and User-Agent values are processed transiently. Raw values, cookies, cross-request visitor identifiers, and third-party IP sharing are outside the analytics design. Country resolution is available but disabled by default and still requires explicit privacy, licensing, retention, update, and monitoring decisions before production enablement can be claimed.

## Architecture Constraints

- Use a feature-oriented modular monolith rather than global controller, service, and repository buckets.
- Keep domain, application, and infrastructure boundaries inside features where they separate real responsibilities.
- Treat PostgreSQL as the authoritative store for links, identity, ownership, tokens, quotas, and analytics aggregates.
- Add infrastructure only with behavior that consumes it. Redis, Kafka, and OpenAPI are not implemented.
- Keep browser traffic same-origin. Angular uses relative API requests, while Spring Boot owns link resolution and business rules.
- Keep backend build and verification assets under `backend/`, frontend assets under `frontend/`, production assets under `deploy/`, and bounded infrastructure harnesses under `harness/`.

See [Production Edge Gateway](../architecture/production-edge-gateway.md) for request routing, trust boundaries, and recovery limits.

## Production Model

The public application runs on a VPS behind a shared Dockerized Caddy gateway. Caddy terminates TLS and connects the Angular and Spring Boot containers through the external `shortlink-edge` network. PostgreSQL is reachable only on an internal Docker network.

Deployment builds exact-revision frontend and backend images, records content-addressed image identities, validates protected configuration, and creates a mode-`0600` PostgreSQL backup. The backup is restored into an isolated database and queried before activation. Application rollback reactivates retained image identities; it does not reverse PostgreSQL data or Flyway migrations.

Email delivery uses a provider-neutral Spring Mail adapter. The public setup guide documents Resend as the intended SMTP configuration without claiming which protected provider configuration is active.

## Deferred Capabilities

- Redis caching and invalidation behavior.
- Kafka event contracts, delivery guarantees, and consumers.
- OpenAPI publication and public API evolution policy.
- Account profile editing, administration, moderation, and audit workflows.
- Destination editing and lifecycle policies beyond creation-time expiry and the current restore window.
- Additional integrations and broader browser support policy.

## Open Gaps

- Backups remain on the same VPS. Encrypted off-server storage, automated retention, and recurring restore exercises are not implemented.
- Monitoring and alerting are missing for the application, database, TLS, email, reputation checks, backups, and deployments.
- Release and image pruning is manual, and deployment is not fully automated.
- Country analytics production enablement is not established by tracked configuration.
- SMTP credential rotation, bounce and complaint handling, and provider monitoring need operational ownership.
- The system does not claim high availability or complete disaster recovery.
