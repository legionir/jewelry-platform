/** PostgreSQL/RLS integration coverage for production cost snapshots. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, destroyDb, migrations, runMigrations, withTenant, type JipDb } from '@jip/database';
import { sql } from 'kysely';
import { randomUUID } from 'node:crypto';
import { KyselyProductionOrderRepository } from './contexts/production/infrastructure/kysely.repositories.js';
import { KyselyProductionCostRepository } from './contexts/production/infrastructure/costing.kysely.js';
import { costProductionOrderUseCase } from './contexts/production/application/costing.js';
import type { ProductionOrder } from './contexts/production/domain/production-order.js';

const databaseUrl = process.env.DATABASE_URL;
const describePg = databaseUrl && /^postgres(ql)?:\/\//.test(databaseUrl) ? describe : describe.skip;

describePg('production costing PostgreSQL RLS', () => {
  let db: JipDb;
  const orgA = randomUUID();
  const orgB = randomUUID();
  const orderId = randomUUID();
  const actorId = randomUUID();
  const now = new Date();
  let orders: KyselyProductionOrderRepository;
  let costRepository: KyselyProductionCostRepository;

  beforeAll(async () => {
    db = createDb({ databaseUrl: databaseUrl as string });
    if (process.env.PG_SKIP_MIGRATIONS !== '1') await runMigrations(db, migrations);
    for (const [id, slug] of [[orgA, 'costing-a'], [orgB, 'costing-b']] as const) {
      await db.insertInto('organizations').values({
        id, name: slug, slug: `${slug}-${id.slice(0, 8)}`, type: 'manufacturer', status: 'active',
      }).execute();
    }
    orders = new KyselyProductionOrderRepository(db);
    costRepository = new KyselyProductionCostRepository(db);
    const order: ProductionOrder = {
      id: orderId, organizationId: orgA, code: `C-${orderId.slice(0, 8)}`, productId: randomUUID(),
      quantity: '1', status: 'draft', requestedDate: now, promisedDate: null, priority: 'normal', notes: null,
      bomVersionId: null, routingVersionId: null, releasedAt: null, closedAt: null, cancelReason: null,
      createdAt: now, updatedAt: now,
    };
    await orders.create(order);
  });

  afterAll(async () => { if (db !== undefined) await destroyDb(db); });

  it('persists immutable snapshots under jip_app and hides them from another organization', async () => {
    const role = await db.selectNoFrom(sql<string>`current_user`.as('role')).executeTakeFirstOrThrow();
    expect(role.role).toBe('jip_app');
    const result = await costProductionOrderUseCase({
      productionOrderRepository: orders, productionCostRepository: costRepository,
      clock: { now: () => now }, idGenerator: { generate: () => randomUUID() },
    }, {
      organizationId: orgA, productionOrderId: orderId, method: 'weighted_average', actorId,
      lines: [{ category: 'metal', description: 'gold', quantity: '2', unit: 'g', unitRateRial: '5000000',
        rateSource: 'pg-test-rate', rateCapturedAt: now }],
    });
    expect(result.totalRial).toBe('10000000');
    const snapshots = await costRepository.listByOrder(orgA, orderId);
    expect(snapshots).toHaveLength(1);
    expect(await costRepository.listByOrder(orgB, orderId)).toHaveLength(0);
    await expect(withTenant(db, orgA, (trx) => trx.updateTable('production_cost_snapshots')
      .set({ total_rial: '1' }).where('id', '=', result.id).execute())).rejects.toThrow('append-only');
    await expect(withTenant(db, orgA, (trx) => trx.deleteFrom('production_cost_snapshots')
      .where('id', '=', result.id).execute())).rejects.toThrow('append-only');
  });
});
