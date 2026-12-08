# Phase 12 Acceptance — Compliance, Integrations, Reporting

Scope: compliance rulebook versioning with effective date + active-at
resolution, invoice + reports, real HTTP provider adapters with env
factory (sms/payment/tax/rate, fake default, fail-fast config),
platform-admin tenants/support/providers/outbox-replay/audit,
reporting projections + export jobs, ops snapshots.

Evidence (working tree, apps/api vitest):
- compliance.test.ts 11 + compliance.routes.test.ts 24
  + http-adapters.test.ts 7 = 42 pass
- reporting.test.ts 6 + reporting.routes.test.ts 3 = 9 pass
- platform-admin.test.ts 4 + platform-admin.routes.test.ts 4 = 8 pass
- Total: 7 files / 59 tests, exit 0. tsc --noEmit exit 0.
- Gates: check-file-lines pass, check-context-boundaries pass.
- validate-env.mjs: good values pass, bad provider/URL/timeout rejected.

Verified: immutable versions + activate with effective_from,
GET versions?code=&status=, active-at resolution, HTTP adapters map
network/timeout/invalid responses to AdapterInvocationError (502)
with no secret leakage, platform probes use real ports via factory.
