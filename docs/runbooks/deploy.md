# Runbook — Deploy (JIP)
Target: Fastify API (@jip/api) + 6 Angular apps, Postgres + Redis + MinIO via docker-compose.
Pre: Node 22, pnpm 9+, env from env.example (no secrets in repo).
1. pnpm install --frozen-lockfile
2. pnpm typecheck && pnpm test (must be 386/386, gates: check-file-lines, check-context-boundaries)
3. docker compose up -d postgres redis minio; run Kysely migrations (pnpm --filter @jip/api exec tsx src/scripts/migrate.ts or npm run migrate)
4. pnpm build; deploy apps/api/dist + apps/*-web/dist per manifest in infra/
5. Verify: GET /ops/health, /ops/readyz; check OpenAPI /docs; smoke: OTP request (Fake SMS in staging, real provider in prod via env).
Rollback: see rollback.md. RTO 30m, RPO 15m (DB backup every 15m, MinIO versioned).
