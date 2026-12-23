import { getEnv } from '../env.js';

/**
 * مسیرهای حذف/پوشاندن مقادیر حساس در لاگ ساخت‌یافته (pino redact).
 * هم ریشه و هم یک سطح تودرتو (`*.<field>`) پوشانده می‌شود تا شماره تماس، توکن،
 * کد یک‌بارمصرف و کلیدها هرگز به لاگ نرسند (QLT-06 / OWASP Logging).
 */
export const REDACT_PATHS: readonly string[] = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-platform-key"]',
  'req.headers["set-cookie"]',
  'res.headers["set-cookie"]',
  'password',
  '*.password',
  'passwordHash',
  '*.passwordHash',
  'token',
  '*.token',
  'accessToken',
  '*.accessToken',
  'refreshToken',
  '*.refreshToken',
  'secret',
  '*.secret',
  'apiKey',
  '*.apiKey',
  'phone',
  '*.phone',
  'mobile',
  '*.mobile',
  'nationalId',
  '*.nationalId',
  'otp',
  '*.otp',
  'otpCode',
  '*.otpCode',
];

/** جایگزین یکسان برای هر مقدار حساس در لاگ. */
export const REDACT_CENSOR = '[REDACTED]';

/**
 * ساخت logger پایه (pino) با redaction مقادیر حساس.
 * سطح لاگ از env (LOG_LEVEL) خوانده می‌شود.
 */
export async function buildLogger() {
  const env = getEnv();
  const isProduction = env.NODE_ENV === 'production';

  const { default: pino } = await import('pino');

  return pino({
    level: env.LOG_LEVEL,
    redact: {
      paths: [...REDACT_PATHS],
      censor: REDACT_CENSOR,
    },
    base: { service: 'jip-api' },
    ...(isProduction
      ? {}
      : {
          transport: {
            target: 'pino-pretty',
            options: { colorize: true, translateTime: 'SYS:standard' },
          },
        }),
  });
}

export type AppLogger = Awaited<ReturnType<typeof buildLogger>>;
