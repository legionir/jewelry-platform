import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import type { ProductionCostRepository } from '../application/costing.js';
import type { ProductionCostSnapshot } from '../domain/costing.js';

type Row = Record<string, unknown>;
const s = (v: unknown) => String(v);
const date = (v: unknown) => v instanceof Date ? v : new Date(String(v));
const json = <T>(v: unknown): T => (typeof v === 'string' ? JSON.parse(v) : v) as T;

export class KyselyProductionCostRepository implements ProductionCostRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async append(snapshot: ProductionCostSnapshot): Promise<ProductionCostSnapshot> {
    await withEffectiveTenant(this.db, snapshot.organizationId, async (trx) => {
      await trx.insertInto('production_cost_snapshots').values({
        id: snapshot.id, organization_id: snapshot.organizationId,
        production_order_id: snapshot.productionOrderId, method: snapshot.method,
        lines: JSON.stringify(snapshot.lines), totals_rial: JSON.stringify(snapshot.totalsRial),
        total_rial: snapshot.totalRial, actor_id: snapshot.actorId, created_at: snapshot.createdAt,
      }).execute();
    });
    return snapshot;
  }

  async listByOrder(organizationId: string, productionOrderId: string): Promise<ProductionCostSnapshot[]> {
    return withEffectiveTenant(this.db, organizationId, async (trx) => {
      const rows = await trx.selectFrom('production_cost_snapshots').selectAll()
        .where('organization_id', '=', organizationId).where('production_order_id', '=', productionOrderId)
        .orderBy('created_at', 'asc').execute();
      return rows.map((value) => {
        const r = value as unknown as Row;
        return {
          id: s(r.id), organizationId: s(r.organization_id), productionOrderId: s(r.production_order_id),
          method: s(r.method) as ProductionCostSnapshot['method'],
          lines: json<ProductionCostSnapshot['lines']>(r.lines),
          totalsRial: json<ProductionCostSnapshot['totalsRial']>(r.totals_rial),
          totalRial: s(r.total_rial), actorId: s(r.actor_id), createdAt: date(r.created_at),
        };
      });
    });
  }
}
