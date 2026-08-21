# Analytics Privacy And Operations Release Gates

## Objective

Synchronize canonical repository documentation with the delivered analytics application and define the gates that must pass before production or country enablement.

## Scope

- In scope: privacy behavior, owner visibility, retention/freshness, release gates, operational ownership gaps, and routing after analytics.
- Non-scope: source, tests, migrations, configuration, OpenSpec artifacts, legal approval, CloudFront/Caddy implementation, deployment, commits, staging, and remote publication.
- Rollback boundary: remove this handoff and the documentation synchronization in `CURRENT.md`, `docs/context/README.md`, `docs/product/shortlink-product-brief.md`, and `docs/architecture/single-origin-cloudfront-gateway.md`; application commits remain independently revertible.

## Dependencies

- Start state: analytics chain `a5ca2bd`, `fab3992`, `0c4abbc`, `168bd9d` is present locally.
- Blockers: external infrastructure owner and deployment files are absent; legal/privacy validation, GeoIP provider/license/update ownership, and production operations gates are unresolved.

## Canonical References

- Product direction: [`shortlink-product-brief.md`](../../product/shortlink-product-brief.md#current-evidence)
- Gateway design: [`single-origin-cloudfront-gateway.md`](../../architecture/single-origin-cloudfront-gateway.md#analytics-release-gates)
- Current pointer: [`CURRENT.md`](../CURRENT.md)
- SDD evidence: Engram topics `sdd/add-link-analytics/{spec,design,tasks,apply-progress}`
- Implemented behavior: backend analytics package, redirect controllers, owner analytics endpoint, and Angular owner-links analytics surface.

## Delivered Behavior

- An observation is an active `302` response, not a destination visit. Generated-code and alias requests share one aggregate history; unowned, inactive, failed, `404`, `410`, and other non-`302` outcomes are excluded.
- Analytics is visible only to the current verified owner. Retained inactive history remains readable; unowned links are neither counted nor claimable.
- Daily detail is UTC for the retained twelve-month window, with zero-filled days and a cumulative lifetime total. Reads expose a five-minute freshness bound.
- Country labels use `Other` for named-country totals below five and explicit `Unknown`. Bot classification is binary and does not infer human activity.
- IP and User-Agent are transient. No raw metadata, cookies, cross-request identifiers, or third-party IP sharing are allowed.
- Observation is asynchronous and at-most-once. Queue drops and write failures can lose analytics; they do not block or alter redirects.

## Release Gates

- [ ] EU/EEA transparency and legal/privacy validation cover the metric, visibility, retention, transient inputs, labels, and prohibited identifiers. No legal approval is claimed.
- [ ] GeoIP provider, license, update cadence, freshness alert, and operational owner are assigned.
- [ ] Origin protection, maintained CloudFront ranges, Caddy normalization, and Spring trusted-peer configuration are delivered by the external infrastructure owner.
- [ ] RED evidence passes for direct-origin access, spoofed headers, stale ranges, and malformed/multi-hop proxy chains.
- [ ] Retention purge, purge lag, data freshness, queue/write loss, unknown-country rates, and recovery are monitored without raw metadata.
- [ ] Country enablement remains disabled until all applicable gates pass.

## Verification Evidence

| Inspection | Result |
|---|---|
| Structural readback of changed documents, links, anchors, commit chain, and cross-document claims | PASS — completed after synchronization |
| `git diff --check` | PASS |
| Runtime harness | N/A — documentation-only work; application runtime was not rerun |
| Existing application evidence | Referenced, not rerun: backend, frontend, build, E2E, Compose, and diff evidence is preserved in the cumulative apply-progress artifact |

## Risks And Decisions

- Legal approval, country enablement, external infrastructure delivery, public deployment, remote publication, and lossless analytics are explicitly not claimed.
- CloudFront/Caddy remains blocked separate work because this repository contains no deployment files or assigned owner.
- The next bounded sequence must resolve or assign gateway trust work, or proceed to the next explicitly approved product vertical; administration requirements must not be invented.

## Progress

- Completed: Phase 5 tasks 5.1–5.2; canonical documentation synchronization and release-gate record.
- Remaining: Phase 6 tasks 6.1–6.2, blocked external gateway trust implementation and RED evidence.

## Next Action

Assign the external gateway trust work and its owner, then define the bounded CloudFront/Caddy slice; if that is not approved, select the next product vertical explicitly.
