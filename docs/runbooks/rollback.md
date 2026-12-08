# Runbook — Rollback
Use when: failed deploy, failing health/readiness, error-rate alert >5% or p99>2s.
1. Freeze writes (maintenance flag), snapshot current DB (pg_dump) + MinIO bucket version.
2. Restore previous image: apps/api:<prev-sha>, apps/*-web:<prev-sha> (tags in registry, SHA in release notes).
3. Roll back migrations only if forward-compatible DOWN exists and approved; otherwise forward-fix. Never auto-rollback destructive migrations.
4. Re-run: pnpm typecheck, vitest (386), health/readiness, load-test smoke (20 req, concurrency 5).
5. Unfreeze, monitor observability (logs, metrics, audit) for 30m.
Record: incident.md entry with cause, timeline, action.
