# ShortLink

> A production-minded full-stack URL shortener with secure owner workflows, privacy-minimized analytics, and reproducible deployments.

[![Java 21](https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white)](backend/pom.xml)
[![Spring Boot 3.5.9](https://img.shields.io/badge/Spring_Boot-3.5.9-6DB33F?logo=springboot&logoColor=white)](backend/pom.xml)
[![Angular 22](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)](frontend/package.json)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](docker-compose.yml)
[![MIT License](https://img.shields.io/badge/license-MIT-2F855A)](LICENSE)

[Español](README.md) | **English** · [Live application](https://curtu.link/)

ShortLink supports anonymous link creation and account-based link management. PostgreSQL holds authoritative state, Spring Boot resolves redirects and business rules, and Angular provides the public and owner journeys. This repository contains the application, its verification assets, and the deployment contracts used by the public instance.

## Implemented capabilities

| Area       | Current scope                                                                                               |
| ---------- | ----------------------------------------------------------------------------------------------------------- |
| Links      | Anonymous and authenticated creation, Base62 codes, immutable custom aliases, and persistent redirects      |
| Identity   | Registration, email verification, recovery, HttpOnly cookie JWTs, rotation, revocation, and CSRF protection |
| Management | Owner inventory, search, signed cursors, logical deletion, and a 30-day restoration window                  |
| Analytics  | Owner-only daily and lifetime aggregates, bot classification, and transient IP and User-Agent processing    |
| Protection | Separate owner and HMAC-pseudonymized IP limits; asynchronous destination review through Google Web Risk    |
| Delivery   | Backend, frontend, and Playwright CI; production images, secret validation, and application rollback        |

Country resolution is implemented as an optional capability and remains disabled by default. Redis, Kafka, and OpenAPI are deferred until a concrete capability needs them.

## Architecture

ShortLink is a feature-oriented modular monolith. The backend keeps domain, application, and infrastructure boundaries inside each module, while PostgreSQL remains the only source of truth. In production, Caddy terminates TLS and preserves one origin for the SPA, API, and redirects.

```mermaid
flowchart LR
    browser["Browser"] --> caddy["Caddy<br/>TLS and same origin"]
    caddy --> frontend["Angular"]
    caddy --> backend["Spring Boot"]
    backend --> postgres[("PostgreSQL")]
    backend -. "asynchronous reputation" .-> webrisk["Google Web Risk"]
    backend --> resend["Resend"]
```

| Path                                       | Responsibility                                                      |
| ------------------------------------------ | ------------------------------------------------------------------- |
| [`backend/`](backend/)                     | Java 21, Spring Boot, business modules, Flyway, and tests           |
| [`frontend/`](frontend/)                   | Angular, Vitest, and Playwright E2E journeys                        |
| [`deploy/production/`](deploy/production/) | Production Compose, secret validation, SSH deployment, and rollback |
| [`harness/`](harness/)                     | Bounded test harnesses for infrastructure boundaries                |
| [`docs/`](docs/)                           | Product direction and architecture                                  |

## Quick start

Requirements: Docker with Compose, Java 21, and Node.js `24.19.0` (pinned in [`frontend/.node-version`](frontend/.node-version)).

1. Prepare a local environment without overwriting an existing one, then start PostgreSQL:

   ```bash
   test -e .env.local || cp .env.example .env.local
   docker compose --env-file .env.local up -d --wait postgres
   ```

2. Load the configuration and start the backend:

   ```bash
   set -a
   . ./.env.local
   set +a
   (cd backend && ./mvnw spring-boot:run)
   ```

3. In another terminal, start Angular at `http://localhost:4200/`:

   ```bash
   (cd frontend && npm ci && npm start)
   ```

The example configuration uses `SHORTLINK_REPUTATION_MODE=disabled`: it neither sends destinations to Google nor claims review jobs. See the [frontend guide](frontend/README.md) for E2E commands and isolated ports.

## Local verification

```bash
docker compose config --quiet
docker compose up -d --wait postgres
(cd backend && ./mvnw test)
(cd backend && ./mvnw verify)
(cd frontend && npm ci)
(cd frontend && npm test -- --watch=false)
(cd frontend && npm run build)
```

The integration suites require Docker. The repository also provides the `npm run e2e` full-stack journey documented in [`frontend/README.md`](frontend/README.md).

## Production and security

The public instance runs on a Contabo VPS. Caddy is the only ingress, connects application containers through a dedicated network, and keeps PostgreSQL on a private network. Each deployment retains manifest-bound images, validates secrets, and restores a backup into an isolated database before activating the new application. Rollback switches frontend and backend images; it does not roll back PostgreSQL data or Flyway migrations.

The current limitations are explicit:

- The pre-activation backup remains on the same VPS. Encrypted off-server backup, automated retention, and recurring restore exercises are still pending.
- Monitoring and alerting remain pending for the application, database, TLS, email, reputation, backups, and deployment workflow.
- Image and release cleanup is manual; GHCR and fully automated continuous deployment remain future work.
- The project does not claim high availability or complete disaster recovery.
- Credentials, tokens, private endpoints, and raw analytics metadata must never enter the repository.

Operational prerequisites, failure states, and recovery boundaries are documented in the [production deployment guide](deploy/production/README.md).

<details>
<summary><strong>Configure Google Web Risk</strong></summary>

### Reputation modes

| Mode       | Configuration                               | Behavior                                                                             |
| ---------- | ------------------------------------------- | ------------------------------------------------------------------------------------ |
| `disabled` | The key may remain blank                    | Persists `PENDING` jobs without claiming them, calling Google, or blocking redirects |
| `observe`  | Requires `SHORTLINK_REPUTATION_BACKEND_KEY` | Records verdicts without changing redirects                                          |
| `enforce`  | Requires the key and operational approval   | `BLOCKED` verdicts return the generic not-found response                             |

`observe` and `enforce` prevent startup when the key is blank. The endpoint is fixed to `https://webrisk.googleapis.com`, and the review deadline is 24 hours. The worker and maintenance use internal intervals of 1 second and 1 hour; these are not routine environment settings. Each Lookup request sends one encoded URL per GET and may repeat `threatTypes` to evaluate multiple categories.

Before enabling `enforce`:

1. Create a dedicated Google Cloud project, enable billing, and run `gcloud services enable webrisk.googleapis.com`.
2. Create an API key restricted to Web Risk API. Add a server IP restriction when production has a stable egress IP.
3. Store the key only in `.env.local` or the protected production environment file. Never commit it.
4. Run `observe` first and verify terms, billing, URL-processing disclosure, user warnings, verdict freshness, key scope, TLS, and observed results.
5. Select `enforce` only when that evidence is acceptable for deployment.

Official references: [detect malicious URLs](https://cloud.google.com/web-risk/docs/detect-malicious-urls), [Lookup API](https://cloud.google.com/web-risk/docs/lookup-api), and [manage API keys](https://cloud.google.com/docs/authentication/api-keys).

Manual approve, unblock, and replay actions retain a separate authorization gate. Use `SHORTLINK_REPUTATION_MAINTENANCE_ENABLED=true` with a dedicated `SHORTLINK_REPUTATION_MAINTENANCE_ACTOR` only while running those protected operations. These variables do not expose public endpoints or control automatic maintenance. Rotate any secret that has appeared in logs; never quote it in documentation or issues.

</details>

<details>
<summary><strong>Configure production email with Resend</strong></summary>

Email defaults to `IDENTITY_EMAIL_MODE=log`. To deliver through Resend SMTP, configure the protected backend environment with these values:

| Variable                             | Expected value                           |
| ------------------------------------ | ---------------------------------------- |
| `IDENTITY_EMAIL_MODE`                | `smtp`                                   |
| `IDENTITY_EMAIL_FROM`                | Address from a domain verified in Resend |
| `SPRING_MAIL_HOST`                   | `smtp.resend.com`                        |
| `SPRING_MAIL_PORT`                   | `587`                                    |
| `SPRING_MAIL_USERNAME`               | `resend`                                 |
| `SPRING_MAIL_PASSWORD`               | Resend API key                           |
| `SPRING_MAIL_SMTP_AUTH`              | `true`                                   |
| `SPRING_MAIL_SMTP_STARTTLS_ENABLE`   | `true`                                   |
| `SPRING_MAIL_SMTP_STARTTLS_REQUIRED` | `true`                                   |

Resend requires a verified domain for the sender. The API key used as the SMTP password is secret: store it only in protected runtime configuration and never add a real key to the repository. Verification and recovery emails lead to manual code-entry pages and never place tokens in URLs.

</details>

## Project status

The repository is [public on GitHub](https://github.com/CarrasCode/shortlink), and the application is available at [`curtu.link`](https://curtu.link/).

The priority operational gaps are encrypted off-server PostgreSQL backups with automated retention and documented restore verification, observability, release pruning, and more automated delivery.

## Documentation

- [Product direction and open decisions](docs/product/shortlink-product-brief.md)
- [Production edge gateway architecture](docs/architecture/production-edge-gateway.md)
- [Frontend and Playwright guide](frontend/README.md)
- [Production deployment operations](deploy/production/README.md)
- [MIT License](LICENSE)
