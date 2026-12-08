# Runbook — Incident / On-call
Severity: S1 (data loss, ledger imbalance, tenant leak), S2 (5xx, auth bypass), S3 (degraded).
1. Page on-call, create incident channel, freeze deploys.
2. Triage: ops/logs (requestId trace), audit table, health/readiness, recent deploys.
3. Mitigate: scale, rollback (see rollback.md), revoke sessions if auth issue, block provider on callback duplication.
4. Security: if tenant leak / auth bypass / upload abuse → rotate secrets, revoke tokens, preserve audit (append-only).
5. Postmortem within 48h: root cause, ledger impact (gold/financial journals immutable — reversal via documented reversal, never update/delete posted), follow-ups in plan.
Contacts: platform_operator (limited, time-boxed, audited), see PERMISSIONS_MATRIX.md.
