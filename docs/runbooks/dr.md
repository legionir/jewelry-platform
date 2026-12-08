# Runbook — Disaster Recovery / Backup-Restore

Backups: Postgres pg_dump every 15m (encrypted, offsite), MinIO versioned + daily snapshot, Kysely migrations in repo.
RPO 15m, RTO 1h (isolated restore tested).
Restore (isolated):
1. Provision clean Postgres + MinIO (compose profile).
2. Restore latest backup: pg_restore + MinIO mirror.
3. Run migrations to current SHA, run full vitest (55 files / 473 tests) + tenant-isolation suite.
4. Verify: gold-ledger balance (debit==credit), inventory totals, no private listing in public API, signed URLs reject expired.
5. Promote only after acceptance checklist passes. Document RTO/RPO actuals.

## Automated restore drill (CI, no infra)

apps/api/src/dr.restore.test.ts exercises the snapshot/restore protocol
(createSnapshotSource + createSnapshot from ops) against catalog repos:

1. Seed family + design + sku + variant via application use-cases.
2. Serialize all four repos, wrap in a snapshot entity, JSON round-trip
   (simulates the backup file on disk).
3. Restore into fresh empty repos, read back the private catalog.
4. Assert: 1 item, same family code / sku code / variant.

Last run: 2 tests pass. Any repository used for backups must implement
snapshotData/restoreData or createSnapshotSource throws at wiring time,
so incomplete backups fail fast instead of silently.
