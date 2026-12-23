import { connect } from 'node:net';
import { sql } from 'kysely';
import { createDb, destroyDb, migrations, runMigrations, type JipDb } from '@jip/database';
import { buildApp } from './app.js';
import { getEnv } from './env.js';
import { buildLogger } from './plugins/logging.js';
import { registerDependencyProbe } from './routes/health.js';

/** بررسی TCP reachability برای redis/s3 (بدون کلاینت اضافه). */
function tcpProbe(host: string, port: number): () => Promise<void> {
  return () =>
    new Promise<void>((resolve, reject) => {
      const socket = connect({ host, port });
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new Error(`timeout connecting to ${host}:${port}`));
      }, 1500);
      socket.once('connect', () => {
        clearTimeout(timer);
        socket.end();
        resolve();
      });
      socket.once('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
}

function hostPort(url: string, defaultPort: number): { host: string; port: number } {
  try {
    const parsed = new URL(url);
    return {
      host: parsed.hostname,
      port: parsed.port.length > 0 ? Number(parsed.port) : defaultPort,
    };
  } catch {
    return { host: 'localhost', port: defaultPort };
  }
}

async function main(): Promise<void> {
  // اعتبارسنجی fail-fast محیط؛ در صورت خطا پروسه با پیام واضح متوقف می‌شود.
  const env = getEnv();
  const logger = await buildLogger();

  // اتصال واقعی پایگاه‌داده (DATABASE_URL) و ثبت probe برای /readyz.
  const db: JipDb = createDb({ databaseUrl: env.DATABASE_URL });
  registerDependencyProbe('db', async () => {
    await sql`SELECT 1`.execute(db);
  });

  // اجرای migrationهای اعمال‌نشده پیش از پذیرش ترافیک (idempotent).
  if (env.MIGRATIONS_ON_START) {
    const result = await runMigrations(db, migrations);
    logger.info(
      { applied: result.applied.length, skipped: result.skipped.length },
      'database migrations checked at startup',
    );
  }

  const redis = hostPort(env.REDIS_URL, 6379);
  registerDependencyProbe('redis', tcpProbe(redis.host, redis.port));

  const s3 = hostPort(env.S3_ENDPOINT, 9000);
  registerDependencyProbe('s3', tcpProbe(s3.host, s3.port));

  const app = await buildApp({ env, db, logger });

  try {
    await app.listen({ port: env.PORT, host: '0.0.0.0' });
    logger.info({ port: env.PORT }, `API service listening on port ${env.PORT}`);
  } catch (error) {
    logger.error({ err: error }, 'Failed to start API service');
    process.exit(1);
  }

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down API service');
    await app.close();
    await destroyDb(db);
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void main();
