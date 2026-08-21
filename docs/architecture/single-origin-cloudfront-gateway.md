# Single-Origin CloudFront Gateway

This design replaces the split-origin candidate with one browser-visible production origin: `https://curtu.link`. CloudFront is the public gateway, private S3 serves Angular and static content, and ordered dynamic behaviors forward API, alias, and generated short-code requests to the VPS through Caddy.

Status: approved production design with a locally delivered Spring trusted-peer primitive. The existing relative API call and current-origin public-link construction are topology-compatible and verified product behavior. No AWS resource, production Caddy route, VPS firewall change, DNS record, certificate, or public deployment exists from this design.

## Outcome

- The browser loads Angular, calls `/api/v1/links`, and follows `/{code}` or `/r/{alias}` on `https://curtu.link`.
- Browser requests are same-origin, so production CORS and browser runtime origin configuration are unnecessary.
- CloudFront selects exactly one origin for each request through ordered cache behaviors.
- S3 remains private behind CloudFront origin access.
- API and redirect responses are not cached.
- Future Angular pages live under `/app/**`; root-level application routes remain reserved for generated short codes and approved dynamic namespaces.

## Public Request Contract

| Viewer request                       | CloudFront target | Application owner                                                       |
| ------------------------------------ | ----------------- | ----------------------------------------------------------------------- |
| `GET /` and static application paths | Private S3 origin | Angular build and static assets                                         |
| `/app/**`                            | Private S3 origin | Future Angular client routes                                            |
| `/api/**`                            | VPS custom origin | Caddy forwarding the path unchanged to Spring Boot                      |
| `GET /r/{alias}`                     | VPS custom origin | Spring Boot resolving a case-insensitive alias and returning the external `302` |
| `GET /{code}`                        | VPS custom origin | Spring Boot resolving an exact eight-character code and returning the external `302` |

CloudFront terminates viewer TLS for `curtu.link`. A future infrastructure-only hostname such as `origin.curtu.link` may provide CloudFront-to-Caddy HTTPS, but it is not a browser-visible application domain. Its exact name remains a deployment decision.

## Ordered CloudFront Behaviors

CloudFront evaluates non-default path patterns in configured order and uses the first match. Each behavior selects one origin; it does not choose between origins after a match.

| Order   | Conceptual path pattern       | Origin            | Methods reaching origin                                 | Cache contract                                                  |
| ------- | ----------------------------- | ----------------- | ------------------------------------------------------- | --------------------------------------------------------------- |
| 1       | `/api/*`                      | VPS custom origin | Current API methods only; currently `POST` for creation | Disabled; minimum, default, and maximum TTL are zero            |
| 2       | `/app/*`                      | Private S3 origin | `GET`, `HEAD`                                           | Static assets may cache; client-route HTML uses the HTML policy |
| 3       | `/r/*`                        | VPS custom origin | `GET`, `HEAD`                                           | Disabled initially                                              |
| 4       | `/????????`                   | VPS custom origin | `GET`, `HEAD`                                           | Disabled initially                                              |
| 5       | `/` and the application shell | Private S3 origin | `GET`, `HEAD`                                           | Short HTML TTL with explicit deployment invalidation            |
| Default | Remaining static paths        | Private S3 origin | `GET`, `HEAD`                                           | Content-hashed assets use long immutable caching                |

`/api/*` is ordered before broader patterns so API traffic cannot fall through to S3. `/app/*` reserves a collision-free client-route namespace. `/r/*` sends the reserved alias namespace to the VPS before root-code or static matching; Spring Boot accepts one valid alias segment and returns non-disclosing `404` responses for application-routed malformed or unknown aliases. The web container may reject an invalid request target before application routing. `/????????` uses CloudFront's single-character wildcard eight times to select eight-character root paths for the VPS. This match is intentionally broader than one-segment Base62 codes; Spring Boot rejects anything that is not a resolvable code. The default behavior serves all remaining static paths from S3.

CloudFront's standard allowed-method presets cannot express POST-only forwarding: enabling `POST` enables the full write-method preset. The infrastructure design must therefore add an edge method gate or an equivalent reviewed control so only currently supported API methods reach Caddy. Caddy and Spring Boot remain defense-in-depth method authorities.

## Redirect Routing Coupling

Generated codes are exactly eight Base62 characters. CloudFront path patterns can enforce length with `/????????`, but they cannot enforce the Base62 alphabet. Aliases use `/r/{alias}` and a 3-32 ASCII grammar, so they do not broaden root routing. Spring Boot remains authoritative for both namespaces: invalid or unknown paths forwarded to the VPS must not resolve as links.

This creates an explicit coupling:

- Root static object names and root application routes must not be exactly eight characters.
- Root static paths under `/r/**` are reserved for aliases and must not be published from S3.
- Future Angular pages must use `/app/**`, never arbitrary root routes.
- Variable-length root codes, a changed code alphabet, or another root namespace require topology review before implementation.
- The infrastructure slice must test representative valid and invalid aliases, valid codes, invalid eight-character paths, `/app/**`, `/api/**`, `/`, and static assets against behavior ordering and CloudFront path normalization.

## Static And Dynamic Cache Boundaries

- Content-hashed JavaScript, CSS, fonts, and images may use long immutable caching from S3.
- The application shell uses a short HTML policy and explicit invalidation during frontend publication so it can reference the current hashed assets.
- `/api/**` uses a disabled cache policy. Request bodies and only required headers/query values reach the VPS; cookies are not forwarded without a future requirement.
- `/{code}` and `/r/{alias}` redirect caching is disabled initially. Link expiry, deletion, restoration, negative caching, and invalidation semantics must be designed before any redirect cache is enabled.
- CloudFront error-response configuration must not convert VPS API or redirect failures into the Angular shell.

## Origin Trust Boundaries

The S3 bucket is private and grants reads only through the future CloudFront origin-access configuration. It is not an S3 website endpoint and is not publicly readable.

The VPS custom origin uses HTTPS to Caddy through a certificate-valid origin hostname. The deployment design must prevent practical direct-origin bypass, potentially combining a CloudFront-managed secret origin header, Caddy host/header validation, restricted network exposure, and rotation procedures. Exact controls remain unresolved; no secret value belongs in this document or application source.

Caddy forwards `/api/**`, `/r/**`, and root short-code requests unchanged to Spring Boot on a loopback, private, or container-only listener. PostgreSQL remains private and authoritative. Caddy never owns identifier-to-destination mappings.

The local Spring boundary accepts one normalized IPv4 or IPv6 client address only when the direct peer is configured as trusted Caddy. It fails closed for untrusted peers and malformed, hostname, multi-hop, or zone-scoped values. An isolated fixed-topology Caddy-to-Spring harness passed 8/8 exact scenarios, including spoofed left-most `X-Forwarded-For`, trusted multi-hop and malformed-chain behavior, and direct backend bypass rejection. Caddy may select a valid token from a malformed chain or fall back to its immediate peer; the Spring boundary receives and validates one literal, so this evidence does not claim malformed `X-Forwarded-For` returns HTTP `400`.

## Failure Blast Radius

| Failure                                              | Expected impact                                                                  |
| ---------------------------------------------------- | -------------------------------------------------------------------------------- |
| CloudFront distribution, certificate, or DNS failure | All public traffic is unavailable because CloudFront is the single gateway       |
| S3 origin or frontend publication failure            | Angular and static delivery fail; VPS data remains intact                        |
| VPS, Caddy, Spring Boot, or PostgreSQL failure       | API creation and redirects fail; cached static assets can remain available       |
| Behavior-order mistake                               | Requests can reach the wrong origin, typically producing S3 or VPS 4xx responses |
| Origin-protection mismatch                           | Dynamic behaviors fail at Caddy while static delivery remains available          |
| Cache-policy mistake                                 | API data or redirects can become stale or be exposed beyond intended semantics   |

Single-origin simplicity deliberately concentrates public ingress at CloudFront. Monitoring and rollback must distinguish gateway, static-origin, and dynamic-origin failures.

## Rollout And Rollback

Rollout must remain a separately authorized infrastructure transaction:

1. Prepare the private S3 origin and publish a versioned Angular build without public bucket access.
2. Prepare the HTTPS VPS custom origin, Caddy forwarding, origin protection, and private Spring listener without changing public DNS.
3. Configure CloudFront origins, ordered behaviors, method controls, cache/origin-request policies, SPA routing, and observability.
4. Verify the distribution endpoint against `/`, static assets, `/app/**`, `/api/**`, valid and invalid aliases, valid and invalid eight-character paths, redirects, and failure responses.
5. Attach the `curtu.link` viewer certificate and change DNS only after the pre-DNS checks pass.

Rollback first returns DNS to the previous known-good target when public traffic has moved. Before DNS cutover, remove or correct the candidate distribution configuration without data rollback. This topology changes no PostgreSQL data; S3 artifacts and CloudFront configuration can be retained for diagnosis while access is disabled.

## Remaining Decisions

- AWS account, region, private bucket, origin-access mechanism, distribution, aliases, and infrastructure ownership.
- Exact CloudFront path-pattern declarations and automated ordering assertions.
- Edge mechanism that prevents unsupported API methods from reaching the custom origin.
- `/app/**` SPA rewrite and error-response behavior without masking API or redirect failures.
- Cache, origin-request, response-header, compression, and invalidation policies.
- Infrastructure-only origin hostname, certificate issuance, DNS provider, and TLS policy.
- Caddy host rules, secret-origin-header design, rotation, firewall controls, and direct-origin protection.
- Logging, metrics, alarms, access-log retention, WAF/rate-limiting scope, and cost budgets.
- Container image publication, VPS deployment, health checks, rollback automation, and PostgreSQL backups.
- Redirect caching and invalidation only after link lifecycle semantics are defined.

## Analytics Release Gates

The delivered analytics application is privacy-minimized and owner-only, but it is not production or country enabled. Release must remain blocked until every applicable gate below has an owner and passing evidence:

- **Transparency and legal:** EU/EEA notice explains observed active `302` responses (not destination visits), owner-only visibility, twelve-month daily UTC detail and lifetime total, transient IP/User-Agent processing, `Other`/`Unknown`, binary bot labels, no raw metadata/cookies/identifiers, and at-most-once loss. Legal/privacy validation, legal basis, consent posture, and account-deletion treatment are documented; approval is not claimed here.
- **GeoIP:** provider, license, database update cadence, freshness alarm, and operational owner are documented before country enablement. Missing, invalid, unmapped, or untrusted source data remains `Unknown`.
- **Origin trust:** the Spring trusted-peer primitive and isolated local Caddy-to-Spring evidence are delivered. Production remains blocked until an assigned ingress owner deploys origin protection, maintained CloudFront ranges, Caddy normalization, TLS, firewall controls, and direct-origin denial, then obtains deployment-level spoof, stale-range, and proxy-chain evidence. No production CloudFront/Caddy implementation exists in this repository.
- **Operations:** retention purge, twelve-month boundary, aggregate freshness, queue drops, write failures, unknown-country counts, and recovery alarms are monitored without recording raw IP/User-Agent values. The system must not claim lossless analytics.

Until these gates pass, keep country analytics disabled and do not claim legal approval, external infrastructure delivery, public deployment, or remote publication. Analytics failure must continue to leave the public redirect unchanged.

## Next Concrete Action

Assign production ingress ownership, then implement deployed CloudFront/Caddy origin controls, maintained ranges, TLS, firewall and direct-origin denial. Complete the remaining privacy and operations gates before country enablement or production release.
