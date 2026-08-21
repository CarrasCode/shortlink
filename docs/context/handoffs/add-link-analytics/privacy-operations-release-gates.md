# Analytics Privacy And Operations Release Gates

## Objective

Synchronize canonical repository documentation with delivered analytics and local gateway-trust evidence, then define the gates that must pass before production or country enablement.

## Scope

- In scope: privacy behavior, owner visibility, retention/freshness, local Spring/Caddy trust evidence, release gates, operational ownership gaps, and routing after analytics.
- Non-scope: production code changes, migrations, OpenSpec artifacts, legal approval, production CloudFront/Caddy implementation, deployment, commits, staging, and remote publication.
- Rollback boundary: remove the local harness/fixture work unit and revert this handoff plus the documentation synchronization in `CURRENT.md`, `docs/context/README.md`, `docs/product/shortlink-product-brief.md`, and `docs/architecture/single-origin-cloudfront-gateway.md`; committed application behavior remains independently revertible.

## Dependencies

- Start state: analytics chain through `168bd9d`, release-gate commit `b85e530`, Spring trusted-peer primitive commit `073c772`, and integrated harness commit `9d915e3` are present locally.
- Blockers: external infrastructure owner and deployment files are absent; legal/privacy validation, GeoIP provider/license/update ownership, and production operations gates are unresolved.

## Canonical References

- Product direction: [`shortlink-product-brief.md`](../../../product/shortlink-product-brief.md#current-evidence)
- Gateway design: [`single-origin-cloudfront-gateway.md`](../../../architecture/single-origin-cloudfront-gateway.md#analytics-release-gates)
- Current pointer: [`CURRENT.md`](../../CURRENT.md)
- SDD evidence: Engram topics `sdd/add-link-analytics/{spec,design,tasks,apply-progress}`
- Implemented behavior: backend analytics package, redirect controllers, owner analytics endpoint, and Angular owner-links analytics surface.

## Delivered Behavior

- An observation is an active `302` response, not a destination visit. Generated-code and alias requests share one aggregate history; unowned, inactive, failed, `404`, `410`, and other non-`302` outcomes are excluded.
- Analytics is visible only to the current verified owner. Retained inactive history remains readable; unowned links are neither counted nor claimable.
- Daily detail is UTC for the retained twelve-month window, with zero-filled days and a cumulative lifetime total. Reads expose a five-minute freshness bound.
- Country labels use `Other` for named-country totals below five and explicit `Unknown`. Bot classification is binary and does not infer human activity.
- IP and User-Agent are transient. No raw metadata, cookies, cross-request identifiers, or third-party IP sharing are allowed.
- Observation is asynchronous and at-most-once. Queue drops and write failures can lose analytics; they do not block or alter redirects.
- The Spring boundary accepts one normalized IPv4/IPv6 client IP only from configured direct Caddy peers. It fails closed for untrusted, malformed, hostname, multi-hop, and zone-scoped input.
- Country remains disabled and resolves `Unknown`/`ZZ` without GeoIP.

## Release Gates

- [ ] EU/EEA transparency and legal/privacy validation cover the metric, visibility, retention, transient inputs, labels, and prohibited identifiers. No legal approval is claimed.
- [ ] GeoIP provider, license, update cadence, freshness alert, and operational owner are assigned.
- [x] The local Spring trusted-peer primitive and isolated Caddy-to-Spring boundary evidence are delivered.
- [ ] An assigned production ingress owner deploys CloudFront/Caddy origin controls, maintained ranges, TLS, firewall controls, and direct-origin denial.
- [ ] Deployment-level evidence passes for direct-origin access, spoofed headers, stale ranges, and malformed/multi-hop proxy chains.
- [ ] Retention purge, purge lag, data freshness, queue/write loss, unknown-country rates, and recovery are monitored without raw metadata.
- [ ] Country enablement remains disabled until all applicable gates pass.

## Verification Evidence

| Inspection | Result |
|---|---|
| Structural readback of changed documents, links, anchors, commit chain, and cross-document claims | PASS — completed after synchronization |
| `git diff --check` | PASS |
| Focused trusted-peer tests | PASS — 19/19; referenced, not rerun in this writing transaction |
| Full Maven `test` and `verify` | PASS — 69/69 each; referenced, not rerun in this writing transaction |
| Integrated local Caddy-to-Spring harness | PASS in `9d915e3` — 8/8 exact scenarios; referenced, not rerun in this writing transaction |
| Harness cleanup and artifact boundary | PASS — no resources remained; test fixture absent from the production JAR |
| Compose and diff checks | PASS — referenced prior evidence; writing-transaction diff check rerun |

## Risks And Decisions

- Legal approval, country enablement, external infrastructure delivery, public deployment, remote publication, and lossless analytics are explicitly not claimed.
- Caddy may select a valid token from malformed `X-Forwarded-For` or fall back to the immediate peer. Spring validates the resulting single literal; HTTP `400` for malformed chains is not claimed.
- The earlier pure Caddy stage passed 7/7. Final integrated evidence is the 8/8 Caddy-to-Spring result.
- No production CloudFront/Caddy deployment, maintained AWS ranges, TLS, firewall/origin denial, GeoIP, country enablement, legal approval, public deployment, push, remote, or production readiness is claimed.

## Progress

- Completed: analytics documentation/release gates, Spring trusted-peer primitive, and isolated local Caddy-to-Spring evidence.
- Remaining: assigned production ingress ownership, deployed origin controls and evidence, then legal/privacy, GeoIP, retention, freshness, and operations gates.

## Next Action

Assign production ingress ownership and implement deployed CloudFront/Caddy origin controls, maintained ranges, TLS, firewall and direct-origin denial; then complete the remaining privacy and operations gates.
