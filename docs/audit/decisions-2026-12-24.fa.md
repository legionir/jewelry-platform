# تصمیم‌های ۲۰۲۶-۱۲-۲۴ (ادامه)

## D-47 — تکمیل شاهد اجرایی ۰.۲: trustProxy، Swagger پروداکشن و لاگر ساخت‌یافته
- `buildApp` اکنون `logger?: FastifyBaseLogger` می‌گیرد و cast ندارد؛ تست لاگر pino ساخت‌یافته JSON با `requestId`/`req.url` را تأیید می‌کند.
- تست‌های runtime در `app.test.ts`: در production مسیر `/docs` پیش‌فرض ۴۰۴ و فقط با `SWAGGER_ENABLED=true` فعال؛ با `TRUST_PROXY=true` کلید rate-limit بر `X-Forwarded-For` است و بدون آن بر آدرس سوکت (دو XFF متفاوت از یک سوکت → ۴۲۹).
- local: `pnpm typecheck`, `pnpm lint` (۰ خطا), `pnpm test src/app.test.ts` (۶ تست).
