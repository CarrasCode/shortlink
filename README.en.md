# ShortLink

Shorten a URL without creating an account, or manage links, aliases, and analytics from a verified account.

[![Java 21](https://img.shields.io/badge/Java-21-ED8B00?logo=openjdk&logoColor=white)](backend/pom.xml)
[![Spring Boot 3.5.9](https://img.shields.io/badge/Spring_Boot-3.5.9-6DB33F?logo=springboot&logoColor=white)](backend/pom.xml)
[![Angular 22](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)](frontend/package.json)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](docker-compose.yml)
[![MIT License](https://img.shields.io/badge/license-MIT-2F855A)](LICENSE)

[Español](README.md) | **English** · [Live application](https://curtu.link/) · [Repository](https://github.com/CarrasCode/shortlink)

The capabilities described here were verified at commit `3958651`. The live application may run a different revision; this document does not identify the deployed commit.

## What you can do

- **Create and open links.** Creation may be anonymous or authenticated. Links expire after 30 days unless another option is selected.
- **Configure links as a verified owner.** A verified account can set a custom alias and choose 1, 7, 30, or 90 days, or a permanent link. The alias and expiration cannot be changed after creation.
- **Manage private links.** The dashboard supports creation, search by alias, code, or destination, filters for active, expired, or all links, and pagination with signed cursors. Deletion is logical, with a 30-day restoration window.
- **Read owner analytics.** The dashboard shows global and per-link totals, daily activity, lifetime history, and bot classification. When country lookup is enabled, it shows the top five countries and groups the remainder as `Other`; unresolved cases appear as `Unknown`.
- **Use the Chromium extension.** The Manifest V3 extension shortens HTTP(S) links or selected URLs from the context menu, copies the result, and displays a notification. It does not use cookies, omits credentials, and needs no dependency installation for local testing or packaging. No Chrome Web Store release is documented.

## Account, security, and privacy

The identity journey includes registration, email verification, login, and account recovery. Sessions use JWTs in `HttpOnly` cookies, refresh-token rotation, reuse detection, revocation, and a cookie-and-header CSRF check for state-changing operations.

Analytics are generated only for links associated with an account. During a redirect, the IP address and `User-Agent` are processed transiently for optional country lookup and bot classification; the stored aggregates do not contain those raw values. Creation quotas store an HMAC-pseudonymized IP identity rather than the original IP address.

The application's [privacy policy](https://curtu.link/app/privacidad) explains data processing for the extension and public service.

## Optional capabilities

| Integration            | State at `3958651`                                                                                                                                             | Default                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Country lookup         | Implemented with a local GeoLite2 database and an explicit list of trusted Caddy peers. It requires configuration and an MMDB kept outside Git.                | `ANALYTICS_COUNTRY_ENABLED=false`                                                         |
| Destination reputation | Asynchronous review with owner-visible `PENDING`, `REVIEWED`, and `BLOCKED` states. The `observe` and `enforce` modes require a Google Web Risk key.           | `SHORTLINK_REPUTATION_MODE=disabled`; it neither calls the provider nor blocks redirects. |
| Email                  | Registration and recovery support SMTP delivery. The example configuration includes Resend values, but delivery requires valid credentials and a valid sender. | `IDENTITY_EMAIL_MODE=log`; it sends no email.                                             |

Redis, Kafka, and OpenAPI are not part of this revision.

## Architecture and repository

ShortLink is a feature-oriented modular monolith. Spring Boot contains the identity, link, analytics, and reputation rules; PostgreSQL is the source of truth. Angular consumes the API and serves the public and private journeys.

```mermaid
flowchart LR
    user["Browser or extension"] --> edge["Caddy<br/>TLS and same origin"]
    edge --> ui["Angular"]
    edge --> api["Spring Boot"]
    api --> db[("PostgreSQL")]
    api -. "optional" .-> geo["Local GeoLite2"]
    api -. "optional" .-> risk["Google Web Risk"]
    api -. "optional" .-> smtp["SMTP provider"]
```

| Path                                       | Contents                                                            |
| ------------------------------------------ | ------------------------------------------------------------------- |
| [`backend/`](backend/)                     | Java 21, Spring Boot, business modules, Flyway, and tests           |
| [`frontend/`](frontend/)                   | Angular, Vitest, and Playwright E2E journeys                        |
| [`extension/`](extension/)                 | Chromium Manifest V3 extension, tests, validation, and packaging    |
| [`deploy/production/`](deploy/production/) | Production Compose, secret validation, SSH deployment, and rollback |
| [`harness/`](harness/)                     | Bounded checks for infrastructure boundaries                        |
| [`docs/`](docs/)                           | Product direction and architecture decisions                        |

## Local start

Requirements: Docker with Compose, Java 21, and Node.js `24.19.0`, pinned in [`frontend/.node-version`](frontend/.node-version).

1. Create the local configuration without overwriting an existing file:

   ```bash
   test -e .env.local || cp .env.example .env.local
   ```

2. Set these values in `.env.local` before starting the backend:

   | Variable                                            | Required format                                        |
   | --------------------------------------------------- | ------------------------------------------------------ |
   | `SHORTLINK_CURSOR_SECRET`                           | Non-empty value; use 64 hexadecimal characters         |
   | `SHORTLINK_LINK_CREATION_RATE_LIMIT_IP_HMAC_SECRET` | At least 32 UTF-8 bytes; use 64 hexadecimal characters |
   | `SHORTLINK_PUBLIC_ORIGIN`                           | `http://localhost:4200` for the local journey          |

   Generate two independent assignments with the project's required Node.js runtime, then replace the corresponding blank lines in `.env.local`:

   ```bash
   node -e 'const { randomBytes } = require("node:crypto"); for (const name of ["SHORTLINK_CURSOR_SECRET", "SHORTLINK_LINK_CREATION_RATE_LIMIT_IP_HMAC_SECRET"]) console.log(name + "=" + randomBytes(32).toString("hex"));'
   ```

   Each generated value contains 64 lowercase hexadecimal characters and is 64 UTF-8 bytes. Because the next step sources `.env.local` as shell code, every value must be a shell-safe, single-line assignment. Do not include spaces, quotes, `#`, backticks, command substitution (`$()`), variable expansion (`${...}`), or other shell metacharacters. The validation contracts are in [`application.yml`](backend/src/main/resources/application.yml) and [`validate-secrets.sh`](deploy/production/validate-secrets.sh); do not add `.env.local` to Git.

3. Load the configuration, generate an ephemeral RSA pair in the backend's format, then start PostgreSQL and Spring Boot:

   ```bash
   set -a
   . ./.env.local
   set +a
   eval "$(node frontend/e2e/support/provision-jwt.mjs)"
   docker compose --env-file .env.local up -d --wait postgres
   (cd backend && ./mvnw spring-boot:run)
   ```

   The generator emits the RSA private key as Base64 PKCS#8, the public key as Base64 X.509/SPKI, and disables secure cookies only for that local shell. Persistent or production keys must use the same format and follow the protected contract under [`deploy/production/`](deploy/production/README.md).

4. In another terminal, start Angular:

   ```bash
   (cd frontend && npm ci && npm start)
   ```

The application is available at `http://localhost:4200/`. The E2E journey provides an isolated alternative that creates its own keys, ports, and database; see the [frontend guide](frontend/README.md).

## Verification

### Backend and Compose

```bash
docker compose config --quiet
docker compose up -d --wait postgres
(cd backend && ./mvnw test)
(cd backend && ./mvnw verify)
```

The `pom.xml` does not configure Maven Failsafe, and Surefire does not select classes ending in `*IT` by default. `test` and `verify` run Maven's normal test selection, but not those integration classes. To include them explicitly, with Docker available:

```bash
(cd backend && ./mvnw -Dtest='*IT' test)
```

### Frontend and browser

```bash
(cd frontend && npm ci)
(cd frontend && npm test -- --watch=false)
(cd frontend && npm run build)
(cd frontend && npm run e2e:install)
(cd frontend && npm run e2e)
```

The E2E journey requires Docker, Docker Compose, Java 21, and the repository's Node.js version.

### Extension

Do not run `npm install` or `npm ci` under `extension/`; it has no external dependencies.

```bash
(cd extension && npm test)
(cd extension && npm run validate)
(cd extension && npm run package)
```

Packaging writes a deterministic upload archive under `extension/dist/`.

### Operational harnesses

```bash
bash -n deploy/production/deploy.sh deploy/production/remote-deployment.sh deploy/production/test-deployment-workflow.sh deploy/production/test-support/docker deploy/production/test-support/sync
bash deploy/production/test-runtime-contract.sh
bash deploy/production/test-deployment-workflow.sh
```

At `3958651`, the GitHub workflows run `./mvnw verify`, the frontend tests and build, and the full-stack Playwright journey. They do not separately run the `*IT` classes, extension checks, or deployment harnesses.

## Deployment contract

The repository can deploy only a clean, committed `HEAD`. It retains the source archive and content-addressed images, binds them to a release manifest, and validates secrets and image identities before activation. As a pre-activation gate, it creates a mode-`0600` PostgreSQL backup, checks its contents, and restores it into an isolated database.

Rollback switches the application to the previous manifest's retained images. It does not roll back data or Flyway migrations. Backups remain unencrypted on the same VPS and do not provide disaster recovery. The repository also provides no evidence of high availability, off-server backup, automated retention, or complete monitoring. This contract describes behavior implemented and tested in the repository; it does not establish that `3958651` is the live application's active revision.

See the [deployment guide](deploy/production/README.md) for prerequisites, uncertain states, and recovery limits.

## Documentation

- [Product direction and open decisions](docs/product/shortlink-product-brief.md)
- [Production edge gateway architecture](docs/architecture/production-edge-gateway.md)
- [Frontend and Playwright guide](frontend/README.md)
- [Production deployment operations](deploy/production/README.md)
- [MIT License](LICENSE)
