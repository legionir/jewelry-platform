# Runbook — Incident / On-call
Severity: S1 (data loss, ledger imbalance, tenant leak), S2 (5xx, auth bypass), S3 (degraded).
1. Page on-call, create incident channel, freeze deploys.
2. Triage: ops/logs (requestId trace), audit table, health/readiness, recent deploys.
3. Mitigate: scale, rollback (see rollback.md), revoke sessions if auth issue, block provider on callback duplication.
4. Security: if tenant leak / auth bypass / upload abuse → rotate secrets, revoke tokens, preserve audit (append-only).
5. Postmortem within 48h: root cause, ledger impact (gold/financial journals immutable — reversal via documented reversal, never update/delete posted), follow-ups in plan.
Contacts: platform_operator (limited, time-boxed, audited), see PERMISSIONS_MATRIX.md.

## Alerts (قرارداد `ops/observability/alerts.json`)

قواعد هشدار و پنل‌های داشبورد در `ops/observability/` نگهداری می‌شوند و با `pnpm check:obs` اعتبارسنجی می‌شوند: هر متریک/کاوش‌گر باید در `/ops/metrics` یا probeهای `/healthz` و `/readyz` واقعاً تولید شود، آستانه‌ها با `docs/implementation/slo.md` تراز باشند و هر هشدار اینجا بخش خودش را داشته باشد. اتصال به Alertmanager/Grafana یک کار عملیاتی بیرون از مخزن است.

### JipHighErrorRate
نسبت پاسخ‌های 5xx در ۵ دقیقه بیش از ۵٪. گام‌ها: triage با `requestId` در `/ops/logs`، بررسی دیپلوی اخیر، در صورت نیاز rollback (`rollback.md`). شدت S2.

### JipReadLatencyBudgetHigh
میانگین مدت درخواست‌های خواندنی کاتالوگ/محصولات بیش از ۳۰۰ms در ۱۰ دقیقه. گام‌ها: بررسی کندی ایندکس/DB، `slo.smoke` و `scripts/load-test.mjs`، مقایسه با آخرین دیپلوی. محدودیت: تا راه‌اندازی histogram در پروداکشن این هشدار میانگین است نه p95. شدت S2.

### JipWriteLatencyBudgetHigh
میانگین درخواست‌های نوشتنی (POST/PUT/PATCH/DELETE) بیش از ۶۰۰ms در ۱۰ دقیقه. گام‌ها: بررسی قفل تراکنش/outbox و صف idempotency؛ در صورت اشباع، scale یا rollback. شدت S2.

### JipRateLimitedSpike
بیش از ۱۰٪ درخواست‌ها در ۵ دقیقه ۴۲۹ گرفته‌اند. گام‌ها: تفکیک بر اساس IP/route، بررسی حملهٔ OTP/ورود، تنظیم موقت سقف یا بلاک IP در لبه. شدت S3.

### JipHealthProbeFailing
کاوش‌گر `/healthz` یک دقیقه غیر ۲۰۰ است. گام‌ها: بررسی زنده‌بودن پردازش و پورت، restart سالم، بررسی لاگ‌های استارت. شدت S2.

### JipReadinessFailing
کاوش‌گر `/readyz` یک دقیقه غیر ۲۰۰ است (Postgres/Redis/وابستگی). گام‌ها: بررسی وضعیت Postgres و Redis، توقف ترافیک با LB در صورت نیاز، بازیابی طبق `dr.md`. شدت S1.
