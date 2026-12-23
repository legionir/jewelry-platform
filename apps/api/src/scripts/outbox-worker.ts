/**
 * Outbox worker — مصرف پیام‌های pending جدول outbox_messages و ارسال آن‌ها.
 *
 * استفاده:
 *   DATABASE_URL=... pnpm --filter @jip/api worker:outbox
 *
 * رفتار:
 * - هر OUTBOX_POLL_MS میلی‌ثانیه یک دور processOutbox اجرا می‌شود.
 * - ارسال‌کننده پیش‌فرض: اگر OUTBOX_WEBHOOK_URL تنظیم باشد، هر پیام (envelope
 *   کامل) با POST JSON به همان آدرس ارسال می‌شود؛ در غیر این صورت پیام فقط
 *   log می‌شود (حالت توسعه/تست).
 * - قفل advisory در سطح پایگاه‌داده تضمین می‌کند چند نمونه worker هم‌زمان یک
 *   پیام را دوبار ارسال نکنند (در هر لحظه فقط یک نمونه دور را اجرا می‌کند).
 * - worker برای دیدن پیام‌های همه سازمان‌ها باید با نقش DB دارای مجوز
 *   عبور از RLS (مالک/سرویس) اجرا شود؛ در غیر این صورت فقط پیام‌های
 *   سازمان جاری (در صورت تنظیم) دیده می‌شوند.
 */
import { sql } from 'kysely';
import { createDb, destroyDb } from '@jip/database';
import pino from 'pino';
import { createKyselyOutboxRepository } from '../contexts/outbox/infrastructure/kysely.repositories.js';
import { processOutbox } from '../contexts/outbox/application/process-outbox.js';
import { systemClock } from '../contexts/memberships/application/ports.js';
import type { OutboxMessage } from '../contexts/outbox/domain/outbox-message.js';

/** کلید ثابت قفل advisory worker (عدد دلخواه ۶۴ بیتی). */
const WORKER_LOCK_KEY = 728391001;

function buildSender(webhookUrl: string | undefined): (message: OutboxMessage) => Promise<void> {
  if (webhookUrl === undefined || webhookUrl.length === 0) {
    return async (message) => {
      console.log(JSON.stringify({ event: 'outbox.message', id: message.id, topic: message.topic }));
    };
  }
  return async (message) => {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(message),
    });
    if (!response.ok) {
      throw new Error(`outbox webhook responded ${response.status}`);
    }
  };
}

async function main(): Promise<void> {
  // worker فقط به DATABASE_URL نیاز دارد و نباید به کلیدهای JWT/OTP/سرویس‌های
  // دیگر API وابسته باشد؛ اعتبارسنجی حداقلی همین‌جا انجام می‌شود.
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl === undefined || !/^postgres(ql)?:\/\//.test(databaseUrl)) {
    throw new Error('DATABASE_URL (postgres://...) برای outbox worker الزامی است.');
  }
  const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });
  const db = createDb({ databaseUrl });
  const repository = createKyselyOutboxRepository(db);
  const sendMessage = buildSender(process.env.OUTBOX_WEBHOOK_URL);
  const parsedPoll = Number(process.env.OUTBOX_POLL_MS ?? 5000);
  const pollMs = Number.isFinite(parsedPoll) && parsedPoll >= 100 ? parsedPoll : 5000;
  let running = true;

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'outbox worker stopping after current cycle');
    running = false;
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  try {
    while (running) {
      let locked = false;
      try {
        const lock = await sql<{ locked: boolean }>`SELECT pg_try_advisory_lock(${WORKER_LOCK_KEY}) AS locked`.execute(db);
        locked = lock.rows[0]?.locked === true;
        if (locked) {
          const result = await processOutbox({ outboxRepository: repository, clock: systemClock, sendMessage });
          if (result.sent + result.failed + result.retried > 0) {
            logger.info(result, 'outbox cycle completed');
          }
        }
      } catch (error) {
        logger.error({ err: error }, 'outbox cycle failed');
      } finally {
        if (locked) {
          try {
            await sql`SELECT pg_advisory_unlock(${WORKER_LOCK_KEY})`.execute(db);
          } catch {
            // اتصال بسته شده؛ قفل با قطع نشست آزاد می‌شود.
          }
        }
      }
      if (running) {
        await new Promise((resolve) => setTimeout(resolve, pollMs));
      }
    }
  } finally {
    await destroyDb(db);
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
