import { z } from 'zod';

/**
 * Schema محیط اجرایی سرویس API.
 * اعتبارسنجی fail-fast: در صورت نبود/نادرستی هر متغیر، پروسه با پیام واضح متوقف می‌شود.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace'])
    .default('info'),

  DATABASE_URL: z
    .string()
    .url()
    .refine((value) => value.startsWith('postgres://') || value.startsWith('postgresql://'), {
      message: 'DATABASE_URL must start with postgres:// or postgresql://',
    }),
  REDIS_URL: z
    .string()
    .url()
    .refine((value) => value.startsWith('redis://') || value.startsWith('rediss://'), {
      message: 'REDIS_URL must start with redis:// or rediss://',
    }),

  S3_ENDPOINT: z.string().url(),
  S3_REGION: z.string().min(1),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(1),
  S3_BUCKET: z.string().min(1),
  S3_FORCE_PATH_STYLE: z
    .string()
    .default('true')
    .transform((value) => value === 'true'),

  JWT_SECRET: z
    .string()
    .min(32, { message: 'JWT_SECRET must be at least 32 characters long' }),

  /** secret قبلی JWT فقط در پنجرهٔ چرخش (برای پذیرش توکن‌های صادرشده با کلید قدیمی). */
  JWT_PREVIOUS_SECRET: z
    .string()
    .min(32, { message: 'JWT_PREVIOUS_SECRET must be at least 32 characters long' })
    .optional(),

  /** secret (pepper) برای هش کردن کد OTP؛ هرگز در DB ذخیره نمی‌شود. */
  OTP_SECRET: z
    .string()
    .min(32, { message: 'OTP_SECRET must be at least 32 characters long' }),

  /** اعتماد به X-Forwarded-For؛ فقط وقتی API پشت پروکسی معتبر است true شود. */
  TRUST_PROXY: z.string().optional(),
  /** سقف درخواست در دقیقه برای هر کلاینت (پیش‌فرض ۳۰۰). */
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).optional(),
  /** store محدودکنندهٔ نرخ: memory (تک‌نمونه، پیش‌فرض) یا redis (مشترک چندنمونه‌ای). */
  RATE_LIMIT_BACKEND: z.enum(['memory', 'redis']).optional(),
  /** store idempotency: memory (تک‌نمونه، پیش‌فرض) یا redis (مشترک چندنمونه‌ای با TTL). */
  IDEMPOTENCY_BACKEND: z.enum(['memory', 'redis']).optional(),
  /** حداکثر اندازه بدنهٔ JSON درخواست به بایت (پیش‌فرض ۱ مگابایت). بدنهٔ بزرگ‌تر → ۴۱۳. */
  BODY_LIMIT_BYTES: z.coerce.number().int().min(1024).max(52_428_800).optional(),
  /**
   * secret امضای HMAC لینک‌های امضاشدهٔ فایل/سند (DOCUMENT_SIGNING_SECRET).
   * در production الزامی است؛ مقدار dev فقط در محیط‌های غیر production استفاده می‌شود.
   */
  DOCUMENT_SIGNING_SECRET: z.string().min(32).optional(),
  /** secret قبلی امضای اسناد فقط در پنجرهٔ چرخش؛ برای اعتبارسنجی لینک‌های قدیمی. */
  DOCUMENT_SIGNING_PREVIOUS_SECRET: z.string().min(32).optional(),
  /** نمایش Swagger UI؛ پیش‌فرض در پروداکشن خاموش است. */
  SWAGGER_ENABLED: z
    .string()
    .optional()
    .transform((value) => (value === undefined ? undefined : value === 'true')),

  CORS_ORIGINS: z
    .string()
    .default('http://localhost:4200')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    ),

  /** کلید دسترسی ادمین پلتفرم (هدر x-platform-key). در production الزامی است. */
  PLATFORM_ADMIN_KEY: z.string().min(16).optional(),

  /**
   * اجرای migrationهای @jip/database هنگام بالا آمدن سرویس (پیش‌فرض true).
   * در استقرارهایی که migration را جدا (job/CI) اجرا می‌کنند با false خاموش شود.
   */
  MIGRATIONS_ON_START: z
    .string()
    .optional()
    .transform((value) => (value === undefined ? true : value !== 'false' && value !== '0'))
    .optional(),

  /** فاصله polling پایه outbox worker به میلی‌ثانیه (پیش‌فرض ۵۰۰۰). */
  OUTBOX_POLL_MS: z.coerce.number().int().min(100).optional(),

  /** فاصله polling worker بیلینگ به میلی‌ثانیه (پیش‌فرض ۶۰۰۰۰). */
  BILLING_POLL_MS: z.coerce.number().int().min(1000).optional(),

  /** آدرس webhook تحویل بیرونی اعلان‌ها (push/ایمیل/SMS). خالی = Fake در dev. */
  NOTIFICATION_WEBHOOK_URL: z.string().optional(),
  NOTIFICATION_API_KEY: z.string().optional(),
  NOTIFICATION_TIMEOUT_MS: z.coerce.number().int().positive().optional(),

  /**
   * کنترل دسترسی بر اساس اشتراک فعال برای درخواست‌های نوشتن سازمانی.
   * پیش‌فرض: در production روشن، در محیط‌های دیگر خاموش. با SUBSCRIPTION_GATE=true/false صریح.
   */
  SUBSCRIPTION_GATE: z
    .string()
    .optional()
    .transform((value) =>
      value === undefined ? undefined : value === 'true' || value === '1',
    )
    .optional(),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `- ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(
      `Environment validation failed. Fix the following and restart:\n${details}`,
    );
  }

  // در production کلید ادمین پلتفرم باید صریحاً تنظیم شده باشد؛ هیچ fallback شناخته‌شده‌ای مجاز نیست.
  if (result.data.NODE_ENV === 'production' && result.data.PLATFORM_ADMIN_KEY === undefined) {
    throw new Error(
      'Environment validation failed. Fix the following and restart:\n- PLATFORM_ADMIN_KEY: در محیط production الزامی است.',
    );
  }

  // در production کلید امضای اسناد هم باید صریح باشد تا لینک‌های امضاشده با مقدار dev جعل‌پذیر نباشند.
  if (result.data.NODE_ENV === 'production' && result.data.DOCUMENT_SIGNING_SECRET === undefined) {
    throw new Error(
      'Environment validation failed. Fix the following and restart:\n- DOCUMENT_SIGNING_SECRET: در محیط production الزامی است (حداقل ۳۲ کاراکتر).',
    );
  }

  return result.data;
}

let cached: Env | null = null;

/** اعتبارسنجی یک‌باره و کش‌کردن نتیجه برای دسترسی‌های بعدی. */
export function getEnv(): Env {
  if (cached === null) {
    cached = parseEnv();
  }
  return cached;
}

/** فقط برای تست‌ها: پاک‌کردن کش env. */
export function resetEnvCache(): void {
  cached = null;
}
