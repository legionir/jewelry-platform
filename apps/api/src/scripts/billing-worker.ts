/**
 * Billing worker — اجرای زمان‌بندی‌شدهٔ خودکارسازی بیلینگ.
 *
 * استفاده:
 *   DATABASE_URL=... pnpm --filter @jip/api worker:billing
 *
 * در هر دور (هر `BILLING_POLL_MS` میلی‌ثانیه، پیش‌فرض ۶۰۰۰۰):
 * 1. یادآوری پایان trial/دوره (اعلان + پیام outbox با موضوع billing.reminder
 *    که worker بیرونی با retry تحویل می‌دهد) و صدور فاکتور دورهٔ بعد.
 * 2. اعمال قیمت‌های زمان‌بندی‌شده‌ای که تاریخ اعتبارشان رسیده است.
 * 3. تلاش مجدد خودکار برای پرداخت‌های ناموفق (با سقف تلاش).
 *
 * قفل advisory سطح پایگاه‌داده تضمین می‌کند چند نمونه هم‌زمان یک دور را
 * هم‌پوشان اجرا نکنند. برای دیدن اشتراک‌های همه سازمان‌ها، نقش DB باید از
 * RLS عبور کند (نقش مالک/سرویس)، مانند outbox worker.
 */
import { sql } from 'kysely';
import { createDb, destroyDb } from '@jip/database';
import pino from 'pino';
import {
  KyselyInvoiceRepository,
  KyselyPaymentRepository,
  KyselyPlanRepository,
  KyselySubscriptionRepository,
} from '../contexts/billing/infrastructure/kysely.repositories.js';
import { createPaymentGateway } from '../contexts/billing/infrastructure/payment-gateway.js';
import { runBillingCycle, type BillingCycleOutput } from '../contexts/billing/application/billing-cycle.js';
import { createKyselyOutboxRepository } from '../contexts/outbox/infrastructure/kysely.repositories.js';
import { systemClock, uuidGenerator } from '../contexts/memberships/application/ports.js';
import { buildNotificationDeliveryDeps } from '../routes/notification-delivery-deps.js';

/** کلید ثابت قفل advisory worker بیلینگ (غیر از کلید outbox worker). */
const WORKER_LOCK_KEY = 728391002;
const DEFAULT_POLL_MS = 60_000;

function hasActivity(result: BillingCycleOutput): boolean {
  const r = result.renewals;
  const p = result.retries;
  return (
    r.reminders.length > 0 ||
    r.invoicesIssued.length > 0 ||
    r.canceled.length > 0 ||
    r.pricesApplied.length > 0 ||
    p.retried.length > 0 ||
    p.skipped.length > 0
  );
}

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl === undefined || !/^postgres(ql)?:\/\//.test(databaseUrl)) {
    throw new Error('DATABASE_URL (postgres://...) برای billing worker الزامی است.');
  }
  const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });
  const db = createDb({ databaseUrl });
  const deps = {
    planRepository: new KyselyPlanRepository(db),
    subscriptionRepository: new KyselySubscriptionRepository(db),
    invoiceRepository: new KyselyInvoiceRepository(db),
    paymentRepository: new KyselyPaymentRepository(db),
    paymentGateway: createPaymentGateway({
      nodeEnv: process.env.NODE_ENV,
      paymentProvider: process.env.PAYMENT_PROVIDER,
      paymentBaseUrl: process.env.PAYMENT_PROVIDER_BASE_URL,
      paymentApiKey: process.env.PAYMENT_PROVIDER_API_KEY,
      paymentTimeoutMs: Number(process.env.PAYMENT_PROVIDER_TIMEOUT_MS ?? 5000),
    }),
    clock: systemClock,
    idGenerator: uuidGenerator,
    notifications: buildNotificationDeliveryDeps(db),
    outbox: { outboxRepository: createKyselyOutboxRepository(db) },
  };
  const parsedPoll = Number(process.env.BILLING_POLL_MS ?? DEFAULT_POLL_MS);
  const pollMs = Number.isFinite(parsedPoll) && parsedPoll >= 1000 ? parsedPoll : DEFAULT_POLL_MS;
  let running = true;

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'billing worker stopping after current cycle');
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
          const result = await runBillingCycle(deps);
          if (hasActivity(result)) {
            logger.info(
              {
                reminders: result.renewals.reminders.length,
                invoicesIssued: result.renewals.invoicesIssued.length,
                canceled: result.renewals.canceled.length,
                pricesApplied: result.renewals.pricesApplied.length,
                retried: result.retries.retried.length,
                skipped: result.retries.skipped.length,
              },
              'billing cycle completed',
            );
          }
        }
      } catch (error) {
        logger.error({ err: error }, 'billing cycle failed');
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
