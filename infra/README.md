# Infra — Local Development Stack

این پوشه استک توسعه محلی JIP را نگه می‌دارد: PostgreSQL، Redis و MinIO.

## پیش‌نیازها

- Docker Desktop (یا هر موتور سازگار با `docker compose`)
- فایل `env.example` در ریشه مخزن (مقادیر پیش‌فرض فقط برای dev)

## بالا آوردن استک (cmd.exe)

از ریشه مخزن:

```cmd
copy env.example .env
docker compose -f infra/docker-compose.yml --env-file .env up -d
docker compose -f infra/docker-compose.yml ps
```

اگر نخواهید فایل `.env` بسازید، می‌توانید مستقیماً از `env.example` استفاده کنید:

```cmd
docker compose -f infra/docker-compose.yml --env-file env.example up -d
```

## سرویس‌ها و پورت‌ها

| سرویس | پورت میزبان | Healthcheck |
|---|---|---|
| PostgreSQL 16 | `${DB_PORT:-5432}` | `pg_isready` |
| Redis 7 | `${REDIS_PORT:-6379}` | `redis-cli ping` |
| MinIO | API `${S3_API_PORT:-9000}` / Console `${S3_CONSOLE_PORT:-9001}` | `mc ready local` |

## Volumeها

- `postgres_data` — داده PostgreSQL
- `redis_data` — داده Redis (AOF فعال)
- `minio_data` — آبجکت‌های MinIO

## خاموش کردن و پاک‌سازی

```cmd
:: توقف سرویس‌ها (داده‌ها حفظ می‌شود)
docker compose -f infra/docker-compose.yml down

:: حذف کامل همراه با volumeها (داده محلی پاک می‌شود)
docker compose -f infra/docker-compose.yml down -v
```

## نکته امنیتی

مقادیر پیش‌فرض credential در `env.example` **فقط برای توسعه محلی** هستند و هرگز نباید در محیط staging/production استفاده شوند. مقادیر واقعی از secret manager تأمین می‌شود.

## وضعیت در محیط فعلی

Docker در این محیط نصب نیست؛ بنابراین این استک فقط به‌صورت فایل تولید و اعتبارسنجی ساختار شده است و اجرا نشده است.
