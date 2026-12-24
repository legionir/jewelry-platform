# قرارداد مشاهده‌پذیری (۴.۲)

- `alerts.json` — قواعد هشدار با نام، شدت (S1/S2/S3)، منبع (metric یا probe)، متریک/کاوش‌گر، عبارت، آستانه، `for` و لینک runbook.
- `dashboard.json` — پنل‌های داشبورد SLO (دسترس‌پذیری، نرخ درخواست، نسبت 5xx، میانگین/بیشینهٔ زمان، ۴۲۹).
- `pnpm check:obs` (و تست `tools/observability-contract.test.mjs`) این قرارداد را اعتبارسنجی می‌کند: هر متریک ارجاع‌شده باید در `apps/api/src/contexts/ops/observability.ts` واقعاً ثبت شود (`http_requests_total` و `http_request_duration_ms_{sum,count,max}`)، هر probe باید در کد API وجود داشته باشد، هر هشدار باید بخش هم‌نام در `docs/runbooks/incident.md` و شدت معتبر داشته باشد، و آستانه‌ها نباید از بودجهٔ SLO (`docs/implementation/slo.md`) شل‌تر باشند.
- اتصال به Grafana/Alertmanager، ذخیره‌سازی بلندمدت متریک و histogram واقعی برای p95 کار عملیاتی بیرون از مخزن است.
