/**
 * تست یکپارچه PostgreSQL برای سفارش مصرف‌کننده (آیتم ۲.۱ پلن اجرایی).
 *
 * روی PostgreSQL واقعی با نقش غیر-superuser و RLS بررسی می‌کند:
 *  - مهاجرت 047 و ذخیره/بازیابی سفارش؛
 *  - جداسازی سازمانی: سازمان دیگر سفارش را نمی‌بیند؛
 *  - پرداخت هم‌زمان با همان کد پیگیری: فقط یک گذار واقعی، دیگری replay؛
 *  - تکرار شمارهٔ سفارش → خطای دامنه‌ای 409.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, destroyDb, migrations, runMigrations, type JipDb } from '@jip/database';
import { randomUUID } from 'node:crypto';
import { KyselyConsumerOrderRepository } from './contexts/consumer-orders/infrastructure/kysely.consumer-order.repository.js';
import {
  cancelConsumerOrderUseCase,
  payConsumerOrderUseCase,
  placeConsumerOrderUseCase,
  createConsumerOrderPaymentIntentUseCase,
  type ConsumerOrderDeps,
} from './contexts/consumer-orders/application/orders.js';
import { OrderError } from './contexts/consumer-orders/domain/errors.js';
import { FakePaymentGateway } from './contexts/billing/infrastructure/fake-payment-gateway.js';
import type { OutboxMessage } from './contexts/outbox/domain/outbox-message.js';
import type { OutboxRepository } from './contexts/outbox/application/ports.js';

const databaseUrl = process.env.DATABASE_URL;
const describePg =
  databaseUrl !== undefined && /^postgres(ql)?:\/\//.test(databaseUrl) ? describe : describe.skip;

class RecordingOutbox implements OutboxRepository {
  readonly published: OutboxMessage[] = [];
  async create(message: OutboxMessage): Promise<OutboxMessage> {
    this.published.push(message);
    return message;
  }
  async findById(id: string): Promise<OutboxMessage | null> {
    return this.published.find((message) => message.id === id) ?? null;
  }
  async listPending(): Promise<{ items: OutboxMessage[]; total: number }> {
    const items = this.published.filter((message) => message.status === 'pending');
    return { items, total: items.length };
  }
  async update(message: OutboxMessage): Promise<OutboxMessage> {
    const index = this.published.findIndex((item) => item.id === message.id);
    if (index >= 0) this.published[index] = message;
    return message;
  }
}

describePg('consumer orders روی PostgreSQL واقعی', () => {
  let db: JipDb;
  const orgA = randomUUID();
  const orgB = randomUUID();
  const consumerId = randomUUID();
  const outbox = new RecordingOutbox();

  const deps: ConsumerOrderDeps = {
    orders: undefined as unknown as ConsumerOrderDeps['orders'],
    outbox,
    paymentGateway: new FakePaymentGateway(),
    clock: { now: () => new Date() },
    idGenerator: { generate: () => randomUUID() },
  };

  beforeAll(async () => {
    db = createDb({ databaseUrl: databaseUrl as string });
    if (process.env.PG_SKIP_MIGRATIONS !== '1') {
      await runMigrations(db, migrations);
    }
    for (const [id, slug] of [[orgA, 'co-buyer-a'], [orgB, 'co-buyer-b']] as const) {
      await db
        .insertInto('organizations')
        .values({ id, name: 'Consumer ' + slug, slug: slug + '-' + id.slice(0, 8), type: 'retailer', status: 'active' })
        .execute();
    }
    deps.orders = new KyselyConsumerOrderRepository(db);
  });

  afterAll(async () => {
    if (db !== undefined) await destroyDb(db);
  });

  const items = [{ name: 'انگشتر', unitPriceRial: '12000000', quantity: 2 }];

  it('persists, reads, enforces RLS isolation and unique order numbers', async () => {
    const order = await placeConsumerOrderUseCase(deps, {
      organizationId: orgA,
      consumerId,
      sellerOrgId: randomUUID(),
      number: 'CO-PG-1',
      items,
    });
    expect(order.totalRial).toBe('24000000');

    const loaded = await deps.orders.findById(orgA, order.id);
    expect(loaded?.number).toBe('CO-PG-1');
    expect(loaded?.totalRial).toBe('24000000');

    expect(await deps.orders.findById(orgB, order.id)).toBeNull();
    expect(await deps.orders.listByConsumer(orgB, consumerId)).toHaveLength(0);

    await expect(
      placeConsumerOrderUseCase(deps, {
        organizationId: orgA,
        consumerId,
        sellerOrgId: randomUUID(),
        number: 'CO-PG-1',
        items,
      }),
    ).rejects.toMatchObject({ code: 'ORDER_NUMBER_DUPLICATE', status: 409 });
  });

  it('serializes concurrent payments: exactly one real transition, one replay, one outbox event', async () => {
    const order = await placeConsumerOrderUseCase(deps, {
      organizationId: orgA,
      consumerId,
      sellerOrgId: randomUUID(),
      number: 'CO-PG-RACE',
      items,
    });
    const before = outbox.published.length;
    const intent = await createConsumerOrderPaymentIntentUseCase(deps, {
      organizationId: orgA, consumerId, orderId: order.id,
    });

    const [first, second] = await Promise.all([
      payConsumerOrderUseCase(deps, {
        organizationId: orgA, consumerId, orderId: order.id, method: 'gateway', paymentRef: intent.gatewayRef,
      }),
      payConsumerOrderUseCase(deps, {
        organizationId: orgA, consumerId, orderId: order.id, method: 'gateway', paymentRef: intent.gatewayRef,
      }),
    ]);
    const flags = [first.replayed, second.replayed].sort();
    expect(flags).toEqual([false, true]);
    expect(first.order.status).toBe('paid');
    expect(second.order.status).toBe('paid');
    const paidEvents = outbox.published
      .slice(before)
      .filter((message) => message.eventType === 'consumer_order.paid');
    expect(paidEvents).toHaveLength(1);

    // سفارش پرداخت‌شده قابل لغو نیست
    await expect(
      cancelConsumerOrderUseCase(deps, { organizationId: orgA, consumerId, orderId: order.id }),
    ).rejects.toMatchObject({ code: 'ORDER_NOT_CANCELLABLE' });

    // کد پیگیری متفاوت روی سفارش پرداخت‌شده → 409
    await expect(
      payConsumerOrderUseCase(deps, {
        organizationId: orgA, consumerId, orderId: order.id, method: 'gateway', paymentRef: 'GW-OTHER',
      }),
    ).rejects.toBeInstanceOf(OrderError);
  });
});
