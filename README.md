# ShortLink

ShortLink is a production-minded URL shortener built to demonstrate a complete Java backend product: durable redirects, secure owner workflows, privacy-minimized analytics, and independently verifiable delivery boundaries.

## Implemented

- Anonymous short-link creation and public redirects backed by PostgreSQL.
- Registration, email verification, recovery, cookie-based JWT sessions, CSRF protection, and token revocation.
- Owner inventory, signed cursor pagination, deletion and 30-day restoration, and immutable custom aliases.
- Owner-only aggregate analytics with transient IP and User-Agent processing; country resolution remains disabled.
- Angular owner journeys, backend/frontend CI, and repository-owned Playwright coverage.
- Production container images, Compose contracts, secret validation, and release/backup schemas.

## Production Direction

The approved initial topology is VPS-only. Existing Dockerized Caddy on the shared VPS is the sole public listener and will connect to ShortLink through a dedicated Docker network. The frontend, backend, and PostgreSQL remain application-owned containers, with PostgreSQL as the source of truth. Same-origin browser behavior is preserved.

CloudFront, private S3 frontend hosting, and Route 53 are deferred scale options, not initial requirements. Planned database backups use S3 in Frankfurt with SSE-S3, a daily recovery point objective, 30 daily plus 12 monthly copies, a required pre-production restore, and monthly restore exercises. No backup resource exists yet.

## Repository Layout

| Path | Purpose |
|---|---|
| `backend/` | Java 21 Spring Boot application, migrations, and tests |
| `frontend/` | Angular application, unit tests, and Playwright journeys |
| `deploy/production/` | Delivered runtime contracts; ingress and recovery integration remain pending |
| `docs/` | Product, architecture, and bounded delivery context |
| `openspec/` | Executable change requirements and historical evidence |

## Local Verification

Prerequisites are Docker with Compose, Java 21, and Node.js 24.19.0.

```bash
docker compose config --quiet
docker compose up -d --wait postgres
(cd backend && ./mvnw test)
(cd backend && ./mvnw verify)
(cd frontend && npm ci && npm test -- --watch=false && npm run build)
```

See [`frontend/README.md`](frontend/README.md) for local UI and full-stack browser commands.

## Production Email

Email delivery defaults to `IDENTITY_EMAIL_MODE=log`. To deliver through an Amazon SES SMTP endpoint, set `IDENTITY_EMAIL_MODE=smtp` and provide these backend environment variables:

| Variable | Value |
|---|---|
| `IDENTITY_EMAIL_FROM` | Verified SES sender address |
| `SPRING_MAIL_HOST` | Regional SES SMTP endpoint, such as `email-smtp.<region>.amazonaws.com` |
| `SPRING_MAIL_PORT` | `587` |
| `SPRING_MAIL_USERNAME` | SES SMTP credential username |
| `SPRING_MAIL_PASSWORD` | SES SMTP credential password |
| `SPRING_MAIL_SMTP_AUTH` | `true` |
| `SPRING_MAIL_SMTP_STARTTLS_ENABLE` | `true` |
| `SPRING_MAIL_SMTP_STARTTLS_REQUIRED` | `true` |

Verify the sender address or domain in the same SES region as the endpoint. While the SES account is in the sandbox, recipients must also be verified. SES SMTP credentials are region-specific and are not AWS access keys; store them only in the production secret environment file. Verification and reset emails direct users to the existing manual code-entry pages and never put tokens in URLs.

## Delivery State

Runtime contracts are delivered and locally verified: independent SDD verification passed with warnings and no critical findings, backend tests passed 69/69, frontend tests passed 74/74, and both Docker images built successfully. Receipt-driven review was clone-locally `disabled/unmanaged`; ordinary repository policy applied.

This is not a public production service. Shared-Caddy ingress and recovery integration, final documentation/evidence, clean-history GitHub publication, DNS/TLS, secrets, backups/restores, VPS deployment, and monitoring remain incomplete. The public repository must start from a new sanitized history; private local history must not be mirror-pushed.

## Security And Privacy

Commit no credentials, private endpoints, raw analytics metadata, or machine-specific paths. Production secrets must pass the delivered secret gate. VPS-local Caddy Git and private receipts are accepted single-host loss risks, so the project does not claim high availability or complete disaster recovery. No public security contact is currently published.

## Next Slices

1. Integrate shared Caddy ingress, dedicated-network routing, and recovery controls.
2. Complete final public documentation and evidence without claiming unfinished external actions.
3. Perform separately authorized publication, infrastructure, deployment, restore, and operational work.
