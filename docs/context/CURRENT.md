# Current Repository State

Last updated: 2026-08-25

- Repository state: production runs application revision `30eb965932add5988e93164e28364d5f9a39e46a` (`feat(repo): add SSH production deployment workflow`). Later repository history is documentation-only closure and does not change the deployed application revision. Related implementation commits are `146f713` for the production secret contract and `58b5754` for the Angular test compiler setup.
- Production state: the [VPS-only Caddy gateway](../architecture/single-origin-cloudfront-gateway.md) is live on Contabo at the exact application revision above. Shared Caddy and `shortlink-edge` provide same-origin TLS routing; frontend, backend, and PostgreSQL are healthy on manifest-bound images. SES SMTP is configured, and reputation runs in `enforce` mode.
- Delivery record: the [SSH production final-delivery handoff](handoffs/ssh-production-deployment/final-delivery.md) owns deployment evidence, rollback, risks, and remaining work. The previous application release `87a9bae2c2cd252ca730a242194aaa093fdc7c8f` remains available for application-only rollback.
- Recovery boundary: deployment proved a mode-`0600`, same-VPS PostgreSQL backup through an isolated restore before activation. This is NOT disaster recovery. Encrypted off-server backup, automated retention, monitoring and alerting, image pruning policy, Git remote and GHCR publication, and fully automated continuous deployment remain pending.
- Deferred product decisions: analytics country enablement remains blocked on legal/privacy, GeoIP, retention, and monitoring decisions. Reputation enforcement is active, but production monitoring and alerting remain pending.

## Next Sequence

Deliver encrypted off-server PostgreSQL backups with automated retention and documented restore verification while preserving the current same-VPS pre-activation restore gate.

`CURRENT.md` is only a pointer. If it conflicts with repository code, executable evidence, or an applicable SDD change, follow the higher source of truth and repair this file.
