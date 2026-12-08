# SLOs and Load Smoke

## Service-level objectives (pilot)

- Availability 99.9% monthly (health + readiness probes).
- Edge p95 latency < 300ms for reads, < 600ms for writes (staging k6).
- RPO 15m, RTO 1h for Postgres/MinIO (see docs/runbooks/dr.md).
- OTP SMS delivery < 30s p95 via configured provider; fake in dev/test.

## Automated smoke (CI, no infra)

apps/api/src/slo.smoke.test.ts boots the real route graph in-process
and asserts on fastify.inject timings:

- 200 sequential hot-route injects (GET /ops/health alternating with
  POST /ops/logs): errors == 0, p95 < 50ms, p99 < 100ms.
- 50-way concurrent health burst: all 200.

Last run: p50=0ms p95=1ms p99=3ms errors=0.

## Staging load (manual, before pilot)

- k6 script targets: GET /healthz, GET /catalog/public,
  POST /auth/otp/request (rate-limit aware), POS sale flow.
- Record p50/p95/p99 + error rate + RTO/RPO actuals into this file.
