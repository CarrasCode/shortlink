# Analytics Privacy And Operations Release Gates

## Objective

Synchronize canonical repository documentation with delivered analytics, local gateway-trust evidence, and the verified local MMDB resolver, then define the gates that must pass before production country enablement.

## Scope

- In scope: privacy behavior, owner visibility, retention/freshness, local Spring/Caddy trust evidence, local MMDB country resolution, release gates, operational ownership gaps, and routing after analytics.
- Non-scope: production MMDB provisioning or enablement, migrations, OpenSpec artifacts, legal approval, deployment, commits, staging, and remote publication.
- Rollback boundary for the local resolver work unit: remove its adapter, tests, and synthetic MMDB fixtures; revert its Maven dependency, configuration path, and resolver wiring. This handoff update remains independently revertible.

## Dependencies

- Start state: analytics chain through `168bd9d`, release-gate commit `b85e530`, Spring trusted-peer primitive commit `073c772`, and integrated harness commit `9d915e3` are present locally.
- Blockers: production MMDB provisioning, provider/license/update ownership, legal/privacy validation, monitoring, stable trusted-Caddy runtime configuration, and country enablement approval remain unresolved.

## Canonical References

- Product direction: [`shortlink-product-brief.md`](../../../product/shortlink-product-brief.md#current-evidence)
- Gateway design: [`VPS-only Caddy gateway`](../../../architecture/single-origin-cloudfront-gateway.md#analytics-release-gates)
- Current pointer: [`CURRENT.md`](../../CURRENT.md)
- SDD evidence: Engram topics `sdd/add-link-analytics/{spec,design,tasks,apply-progress}`
- Implemented behavior: backend analytics package, trusted-IP local MMDB country resolver, redirect controllers, owner analytics endpoint, and Angular owner-links analytics surface.

## Delivered Behavior

- An observation is an active `302` response, not a destination visit. Generated-code and alias requests share one aggregate history; unowned, inactive, failed, `404`, `410`, and other non-`302` outcomes are excluded.
- Analytics is visible only to the current verified owner. Retained inactive history remains readable; unowned links are neither counted nor claimable.
- Daily detail is UTC for the retained twelve-month window, with zero-filled days and a cumulative lifetime total. Reads expose a five-minute freshness bound.
- Country labels use `Other` for named-country totals below five and explicit `Unknown`. Bot classification is binary and does not infer human activity.
- IP and User-Agent are transient. No raw metadata, cookies, cross-request identifiers, or third-party IP sharing are allowed.
- Observation is asynchronous and at-most-once. Queue drops and write failures can lose analytics; they do not block or alter redirects.
- The Spring boundary accepts one normalized IPv4/IPv6 client IP only from configured direct Caddy peers. It fails closed for untrusted, malformed, hostname, multi-hop, and zone-scoped input.
- The local resolver uses one reusable MaxMind reader in `MEMORY` mode, decodes only `country.iso_code`, performs no network lookup, and never persists IP or User-Agent. Enabled startup fails for a missing, unreadable, corrupt, or non-country MMDB.
- Country remains disabled by default. While disabled, no MMDB is opened or required and all observations resolve to `Unknown`/`ZZ`. The active application revision contains the configuration-gated capability, but the 2026-08-26 reconciliation did not establish whether country resolution is enabled in production.

## Release Gates

- [ ] EU/EEA transparency and legal/privacy validation cover the metric, visibility, retention, transient inputs, labels, and prohibited identifiers. No legal approval is claimed.
- [ ] GeoIP provider, license, update cadence, freshness alert, and operational owner are assigned.
- [x] The local Spring trusted-peer primitive and isolated Caddy-to-Spring boundary evidence are delivered.
- [x] Local MMDB country resolution and fail-fast startup validation are implemented and verified without a web-service client.
- [ ] A licensed production country MMDB is provisioned with an assigned update and rollback procedure.
- [ ] Stable trusted-Caddy peer configuration and deployment-level evidence cover direct-backend access, spoofed headers, stale trust configuration, and malformed/multi-hop proxy chains.
- [ ] Retention purge, purge lag, data freshness, queue/write loss, unknown-country rates, and recovery are monitored without raw metadata.
- [ ] Production country enablement is not established and remains unapproved until all applicable gates pass.

## Verification Evidence

| Inspection | Result |
|---|---|
| Structural readback of changed documents, links, anchors, commit chain, and cross-document claims | PASS — completed after synchronization |
| `git diff --check` | PASS |
| Focused local country resolver, configuration, and redirect-isolation tests | PASS — 11/11 with Java 21 |
| Full Maven `test` and `verify` after local resolver implementation | PASS — 133/133 each with Java 21 against an exact isolated backend copy; the repository `target` contained unrelated root-owned classes |
| Focused trusted-peer tests | PASS — 19/19; referenced, not rerun in this writing transaction |
| Integrated local Caddy-to-Spring harness | PASS in `9d915e3` — 8/8 exact scenarios; referenced, not rerun in this writing transaction |
| Harness cleanup and artifact boundary | PASS — no resources remained; test fixture absent from the production JAR |
| Compose checks | PASS — referenced prior evidence; not rerun in this writing transaction |

## Risks And Decisions

- Legal approval, country enablement, external infrastructure delivery, public deployment, remote publication, and lossless analytics are explicitly not claimed.
- Caddy may select a valid token from malformed `X-Forwarded-For` or fall back to the immediate peer. Spring validates the resulting single literal; HTTP `400` for malformed chains is not claimed.
- The earlier pure Caddy stage passed 7/7. Final integrated evidence is the 8/8 Caddy-to-Spring result.
- Local MMDB capability does not imply production provisioning or readiness. No production country database, stable runtime trust configuration, country enablement, legal approval, monitoring approval, deployment, push, or remote publication is claimed by this work unit.

## Progress

- Completed: analytics documentation/release gates, Spring trusted-peer primitive, isolated local Caddy-to-Spring evidence, and local MMDB resolver implementation and verification.
- Remaining: production database provisioning and ownership, stable trusted-Caddy runtime configuration, legal/privacy approval, retention/freshness monitoring, operations evidence, and explicit enablement approval.

## Next Action

Assign production MMDB provider/license/update ownership and complete the legal, trusted-runtime, monitoring, and operations gates before considering country enablement.
