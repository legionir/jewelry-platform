/**
 * سیم‌کشی وابستگی‌های مسیرهای billing (مخازن Kysely در صورت وجود db، وگرنه
 * in-memory) + دروازهٔ پرداخت + تحویل اعلان/outbox.
 */

import type { JipDb } from '@jip/database';
import {
  KyselyInvoiceRepository,
  KyselyPaymentRepository,
  KyselyPlanRepository,
  KyselySubscriptionRepository,
} from '../contexts/billing/infrastructure/kysely.repositories.js';
import {
  InMemoryInvoiceRepository,
  InMemoryPaymentRepository,
  InMemoryPlanRepository,
  InMemorySubscriptionRepository,
} from '../contexts/billing/infrastructure/in-memory.repositories.js';
import { createPaymentGateway } from '../contexts/billing/infrastructure/payment-gateway.js';
import type { BillingRoutesDeps } from '../contexts/billing/presentation/billing.routes.js';
import type { PaymentGateway } from '../contexts/billing/application/ports.js';
import type { OutboxRepository } from '../contexts/outbox/application/ports.js';
import { systemClock, uuidGenerator } from '../contexts/memberships/application/ports.js';
import { buildNotificationDeliveryDeps } from './notification-delivery-deps.js';

export interface BuildBillingDepsOptions {
  db?: JipDb | undefined;
  platformAdminKey?: string | undefined;
  outboxRepository?: OutboxRepository | undefined;
  paymentGateway?: PaymentGateway | undefined;
}

/** ساخت وابستگی‌های مسیرهای billing. */
export function buildBillingDeps(opts: BuildBillingDepsOptions): BillingRoutesDeps {
  const db = opts.db;
  const platformKey =
    opts.platformAdminKey ??
    process.env.PLATFORM_ADMIN_KEY ??
    (process.env.NODE_ENV === 'production' ? '' : 'dev-platform-key');
  return {
    planRepository: db !== undefined ? new KyselyPlanRepository(db) : new InMemoryPlanRepository(),
    subscriptionRepository:
      db !== undefined ? new KyselySubscriptionRepository(db) : new InMemorySubscriptionRepository(),
    invoiceRepository:
      db !== undefined ? new KyselyInvoiceRepository(db) : new InMemoryInvoiceRepository(),
    paymentRepository:
      db !== undefined ? new KyselyPaymentRepository(db) : new InMemoryPaymentRepository(),
    paymentGateway: opts.paymentGateway ?? createPaymentGateway({
      nodeEnv: process.env.NODE_ENV,
      paymentProvider: process.env.PAYMENT_PROVIDER,
      paymentBaseUrl: process.env.PAYMENT_PROVIDER_BASE_URL,
      paymentApiKey: process.env.PAYMENT_PROVIDER_API_KEY,
      paymentTimeoutMs: Number(process.env.PAYMENT_PROVIDER_TIMEOUT_MS ?? 5000),
    }),
    clock: systemClock,
    idGenerator: uuidGenerator,
    notifications: buildNotificationDeliveryDeps(db),
    ...(opts.outboxRepository !== undefined ? { outbox: { outboxRepository: opts.outboxRepository } } : {}),
    ...(platformKey !== '' ? { platformKey } : {}),
  };
}
