import { getEnv } from '../env.js';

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
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.headers.set-cookie',
        'res.headers.set-cookie',
        '*.password',
        '*.token',
        '*.accessToken',
        '*.refreshToken',
        '*.secret',
      ],
      censor: '[REDACTED]',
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
