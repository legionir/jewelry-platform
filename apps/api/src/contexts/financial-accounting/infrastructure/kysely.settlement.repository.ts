/**
 * Financial Accounting context — repository Kysely تسویه‌نامه‌ها (فقط خواندن).
 *
 * نوشتن از `createPgAtomicPostingExecutor` و داخل همان تراکنش اتمیک انجام
 * می‌شود؛ این کلاس ردیف‌های ثبت‌شده را با RLS سازمانی می‌خواند.
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import type { SettlementRepository } from '../application/settlement-ports.js';
import type { Settlement, SettlementMethod } from '../domain/settlement.js';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;

function toIso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function toSettlement(row: Row): Settlement {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    number: String(row.number),
    partyId: String(row.party_id),
    date: toIso(row.date),
    method: row.method as SettlementMethod,
    amountRial: String(row.amount_rial),
    description: String(row.description ?? ''),
    journalEntryId: String(row.journal_entry_id),
    metalMovementId: row.metal_movement_id == null ? null : String(row.metal_movement_id),
    stockMovementId: row.stock_movement_id == null ? null : String(row.stock_movement_id),
    postedBy: String(row.posted_by),
    createdAt: toIso(row.created_at),
  };
}

/** repository Kysely تسویه‌نامه‌ها. */
export class KyselySettlementRepository implements SettlementRepository {
  constructor(private readonly d: Db) {}

  async listByOrganization(organizationId: string): Promise<Settlement[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db)
        .selectFrom('settlements')
        .selectAll()
        .orderBy('created_at', 'asc')
        .execute(),
    );
    return rows.map((row) => toSettlement(row as Row));
  }

  async findById(organizationId: string, id: string): Promise<Settlement | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('settlements').selectAll().where('id', '=', id).executeTakeFirst(),
    );
    return row === undefined ? null : toSettlement(row as Row);
  }
}
