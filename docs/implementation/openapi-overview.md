# OpenAPI Overview — Jewelry Industry Platform API

## Routeهای فعلی

| متد | مسیر | توضیح | کد وضعیت |
|------|------|-------|----------|
| GET | `/` | اطلاعات سرویس و مسیر مستندات | 200 |
| GET | `/healthz` | بررسی سلامت سرویس | 200 |
| GET | `/readyz` | بررسی آمادگی وابستگی‌ها (db, redis, s3) | 200 / 503 |
| GET | `/audit` | (پلیس‌هولدر) زمینه حسابرسی | 200 |
| GET | `/outbox` | (پلیس‌هولدر) زمینه خارجه | 200 |

## دسترسی به Swagger UI

مستندات Swagger UI در مسیر `/docs` در دسترس است.

## قوانین پاسخ خطا

همه پاسخ‌های خطا ساختار زیر دارند:

```json
{
  "error": {
    "code": "string",
    "message": "string",
    "details?": "unknown"
  }
}
```

کدهای خطا: `BAD_REQUEST` (400)، `UNAUTHORIZED` (401)، `FORBIDDEN` (403)،
`NOT_FOUND` (404)، `CONFLICT` (409)، `UNPROCESSABLE_ENTITY` (422)،
`INTERNAL_ERROR` (500).

## قوانین pagination

پاسخ‌های صفحه‌بندی شده ساختار زیر دارند:

```json
{
  "items": [],
  "total": 0,
  "page": 1,
  "pageSize": 20,
  "totalPages": 0
}
```

شماره صفحه و اندازه صفحه از ۱ شروع می‌شوند؛ شماره صفحه خارج از محدوده به مرز نزدیک‌ترین معتبر بازمی‌گردد.
