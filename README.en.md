# ShortLink

Shorten a URL without creating an account, or manage links and analytics from a verified account.

[![Java 21](https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white)](backend/pom.xml)
[![Spring Boot 3.5.9](https://img.shields.io/badge/Spring_Boot-3.5.9-6DB33F?logo=springboot&logoColor=white)](backend/pom.xml)
[![Angular 22](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)](frontend/package.json)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](docker-compose.yml)
[![MIT License](https://img.shields.io/badge/license-MIT-2F855A)](LICENSE)

[Español](README.md) | **English** · [Live application](https://curtu.link/) · [Repository](https://github.com/CarrasCode/shortlink)

This document describes the committed repository state. The live application may run a different revision.

## Capabilities

- **Links:** anonymous or authenticated creation, custom aliases, and expiration after 1, 7, 30, or 90 days, or no expiration. Anonymous links expire after 30 days.
- **Private management:** search and filters, signed-cursor pagination, logical deletion, and restoration for 30 days.
- **Owner analytics:** global and per-link totals, daily activity, lifetime history, bot classification, and optional country grouping.
- **Identity and security:** registration, email verification, account recovery, JWTs in `HttpOnly` cookies, token rotation and revocation, reuse detection, and CSRF protection.
- **Chromium extension:** the Manifest V3 extension included in the repository shortens HTTP(S) URLs from the context menu. It is tested, validated, and locally packageable; no Chrome Web Store publication is claimed.

Anonymous links do not generate analytics. During a redirect, the IP address and `User-Agent` are processed only transiently for optional country lookup and bot classification; raw values are not stored in aggregates.

## Optional features

| Integration | Behavior                                                                                             | Default                                   |
| ----------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Country     | Queries a local GeoLite2 database when configured.                                                   | `ANALYTICS_COUNTRY_ENABLED=false`         |
| Reputation  | Google Web Risk reviews destinations in `observe` or `enforce` mode.                                 | `SHORTLINK_REPUTATION_MODE=disabled`      |
| Email       | SMTP delivers verification and recovery messages when valid credentials and a sender are configured. | `IDENTITY_EMAIL_MODE=log`; sends no email |

## Architecture

ShortLink is a feature-oriented modular monolith. Angular serves public and private journeys, Spring Boot contains the business rules, and PostgreSQL is the source of truth.

```mermaid
flowchart LR
    client["Browser or extension"] --> edge["Caddy: TLS and same origin"]
    edge --> ui[Angular]
    edge --> api[Spring Boot]
    api --> db[(PostgreSQL)]
    api -. optional .-> services["GeoLite2 · Web Risk · SMTP"]
```

## Local start

Requirements: Docker with Compose, Java 21, and Node.js `24.19.0`, pinned in [`frontend/.node-version`](frontend/.node-version).

1. Create the local configuration:

   ```bash
   test -e .env.local || cp .env.example .env.local
   ```

2. Set `SHORTLINK_PUBLIC_ORIGIN=http://localhost:4200` in `.env.local`. Generate two independent secrets and replace the corresponding assignments there:

   ```bash
   node -e 'const { randomBytes } = require("node:crypto"); for (const name of ["SHORTLINK_CURSOR_SECRET", "SHORTLINK_LINK_CREATION_RATE_LIMIT_IP_HMAC_SECRET"]) console.log(name + "=" + randomBytes(32).toString("hex"));'
   ```

   `.env.local` is sourced as shell code: use single-line assignments without spaces, quotes, or metacharacters, and do not add the file to Git.

3. Load the configuration, generate ephemeral RSA keys, and start PostgreSQL and the backend:

   ```bash
   set -a
   . ./.env.local
   set +a
   eval "$(node frontend/e2e/support/provision-jwt.mjs)"
   docker compose --env-file .env.local up -d --wait postgres
   (cd backend && ./mvnw spring-boot:run)
   ```

4. In another terminal, start Angular:

   ```bash
   (cd frontend && npm ci && npm start)
   ```

Open `http://localhost:4200/`. See the [backend configuration](backend/src/main/resources/application.yml), [frontend guide](frontend/README.md), and [deployment guide](deploy/production/README.md) for other environments.

## Verification

```bash
docker compose config --quiet
(cd backend && ./mvnw test)
(cd backend && ./mvnw verify)
(cd frontend && npm ci && npm test -- --watch=false && npm run build)
(cd extension && npm test && npm run validate && npm run package)
```

The normal Maven selection used by `test` and `verify` excludes `*IT` classes. With Docker available, run them explicitly:

```bash
(cd backend && ./mvnw -Dtest='*IT' test)
```

The extension has no external dependencies; do not run `npm install` or `npm ci` under `extension/`. Operational checks are documented in the [production guide](deploy/production/README.md).

## Deployment and limits

The production workflow requires a clean, committed `HEAD`. Before activation, it creates a PostgreSQL backup and tests an isolated restore; rollback restores application images, not data or migrations. The backup remains on the same VPS, so it does not protect against server loss.

## Documentation

- [Product direction and limits](docs/product/shortlink-product-brief.md)
- [Gateway architecture](docs/architecture/production-edge-gateway.md)
- [Privacy policy](https://curtu.link/app/privacidad)
- [Deployment operations](deploy/production/README.md)
- [MIT License](LICENSE)
