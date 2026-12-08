# Phase 13 Acceptance — Hardening, Pilot and Production Readiness

Scope: phase reports 6-13, load SLO smoke, DR restore drill,
pentest checklist, static a11y gate, E2E across 9 groups, runbooks.

Evidence (working tree, apps/api vitest):
- e2e.groups.test.ts 9 pass (identity, keifi, production, sales,
  compliance, discovery, documents, platform-admin, ops)
- slo.smoke.test.ts 2 pass (200 sequential hot-route injects:
  p50=0ms p95=1ms p99=3ms errors=0; 50-way burst all 200)
- dr.restore.test.ts 2 pass (snapshot -> JSON file round-trip ->
  restore into fresh repos -> private catalog intact)
- FULL suite: 55 files / 473 tests, exit 0. tsc --noEmit exit 0.
- Gates: check-file-lines (1064+ files) pass,
  check-context-boundaries pass, check-a11y pass.

Security: uniform error envelope (no stack/secret leak, generic 500),
Zod validation on all routes (VALIDATION_ERROR 400), per-route
rate limits incl. /auth/, platform-key gating (403 without key),
tenant isolation suites per context, security headers
(x-content-type-options nosniff) asserted in ops tests.

Deferred to pilot with real infra: Postgres-backed RLS drill,
k6 edge-latency SLO, external pentest retest, production backup
schedule ownership. See docs/runbooks/dr.md and docs/security/pentest.md.
