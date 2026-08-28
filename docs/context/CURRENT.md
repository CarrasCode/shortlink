# Current Repository State

Last updated: 2026-08-26

- Production state: a read-only reconciliation on 2026-08-26 established a newer active application release and retained previous release. The [VPS-only Caddy gateway](../architecture/single-origin-cloudfront-gateway.md) remains live with manifest-bound frontend and backend services.
- Delivery record: the [SSH production final-delivery handoff](handoffs/ssh-production-deployment/final-delivery.md) owns the exact reconciled release, manifest, and image identities. It also preserves the original activation evidence, rollback boundary, risks, and remaining work.
- Recovery boundary: deployment proved a mode-`0600`, same-VPS PostgreSQL backup through an isolated restore before activation. This is NOT disaster recovery. Encrypted off-server backup, automated retention, monitoring and alerting, image pruning policy, Git remote and GHCR publication, and fully automated continuous deployment remain pending.
- Deferred product decisions: the active application revision contains configuration-gated country analytics, but repository evidence does not establish that it is enabled in production. Enablement remains gated on legal/privacy, GeoIP, retention, and monitoring decisions. Reputation enforcement is active, but production monitoring and alerting remain pending.

## Next Sequence

Deliver encrypted off-server PostgreSQL backups with automated retention and documented restore verification while preserving the current same-VPS pre-activation restore gate.

`CURRENT.md` is only a pointer. If it conflicts with repository code, executable evidence, or an applicable SDD change, follow the higher source of truth and repair this file.
