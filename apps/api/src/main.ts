import { buildApp } from './app.js';
import { getEnv } from './env.js';
import { buildLogger } from './plugins/logging.js';

async function main(): Promise<void> {
  // اعتبارسنجی fail-fast محیط؛ در صورت خطا پروسه با پیام واضح متوقف می‌شود.
  const env = getEnv();
  const logger = await buildLogger();

  const app = await buildApp({ env });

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
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void main();
