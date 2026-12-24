/**
 * Gold Ledger — پیاده‌سازی Kysely روی جداول metal_accounts / metal_movements.
 * دفتر حرکات append-only است (فقط insert و select).
 */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import { computeBalance } from '../domain/metal-account.js';
import type { MetalAccount, MetalType } from '../domain/metal-account.js';
import { parseWeightG } from '../domain/weight.js';
import {
  IdempotencyKeyConflictError,
  MetalAccountNotFoundError,
  NegativeMetalBalanceError,
} from '../domain/errors.js';
import type { MetalMovement, MovementDirection, MovementReason, MovementReferenceType } from '../domain/movement.js';
import type { MetalAccountRepository, MetalMovementRepository } from '../application/ports.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;
const str = (v: unknown): string => String(v);
const optStr = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const date = (v: unknown): Date => new Date(String(v));

function toAccount(r: Row): MetalAccount {
  return {
    id: str(r.id), organizationId: str(r.organization_id), code: str(r.code), name: str(r.name),
    metal: str(r.metal) as MetalType, fineness: Number(r.fineness), isActive: Boolean(r.is_active),
    createdAt: date(r.created_at),
  };
}

function toMovement(r: Row): MetalMovement {
  return {
    id: str(r.id), organizationId: str(r.organization_id), accountId: str(r.account_id),
    direction: str(r.direction) as MovementDirection, weightG: str(r.weight_g),
    fineness: Number(r.fineness), fineGoldEquivalentG: str(r.fine_gold_equivalent_g),
    reason: str(r.reason) as MovementReason, referenceType: str(r.reference_type) as MovementReferenceType,
    referenceId: optStr(r.reference_id), idempotencyKey: optStr(r.idempotency_key),
    reversalOfId: optStr(r.reversal_of_id),
    postedAt: date(r.posted_at), postedBy: str(r.posted_by), createdAt: date(r.created_at),
  };
}

export class KyselyMetalAccountRepository implements MetalAccountRepository {
  constructor(private readonly d: Db) {}

  async create(account: MetalAccount): Promise<MetalAccount> {
    await withEffectiveTenant(this.d, account.organizationId, async (trx) => {
      await (trx as unknown as Db).insertInto('metal_accounts').values({
        id: account.id, organization_id: account.organizationId, code: account.code, name: account.name,
        metal: account.metal, fineness: account.fineness, is_active: account.isActive,
        created_at: account.createdAt,
      } as never).execute();
    });
    return account;
  }

  async findById(organizationId: string, id: string): Promise<MetalAccount | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('metal_accounts').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toAccount(row as Row);
  }

  async findByCode(organizationId: string, code: string): Promise<MetalAccount | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('metal_accounts').selectAll().where('code', '=', code).executeTakeFirst());
    return row === undefined ? null : toAccount(row as Row);
  }

  async listByOrganization(organizationId: string): Promise<MetalAccount[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('metal_accounts').selectAll()
        .orderBy('created_at', 'asc').execute());
    return rows.map((r) => toAccount(r as Row));
  }
}

export class KyselyMetalMovementRepository implements MetalMovementRepository {
  constructor(private readonly d: Db) {}

  async append(movement: MetalMovement): Promise<MetalMovement> {
    return withEffectiveTenant(this.d, movement.organizationId, async (trx) => {
      const executor = trx as unknown as Db;
      const account = await executor.selectFrom('metal_accounts').select('id')
        .where('id', '=', movement.accountId).forUpdate().executeTakeFirst();
      if (account === undefined) throw new MetalAccountNotFoundError(movement.accountId);

      if (movement.idempotencyKey !== null) {
        const duplicate = await executor.selectFrom('metal_movements').selectAll()
          .where('account_id', '=', movement.accountId)
          .where('idempotency_key', '=', movement.idempotencyKey).executeTakeFirst();
        if (duplicate !== undefined) {
          const existing = toMovement(duplicate as Row);
          const sameRequest = existing.direction === movement.direction
            && existing.weightG === movement.weightG
            && existing.fineness === movement.fineness
            && existing.reason === movement.reason
            && existing.referenceType === movement.referenceType
            && existing.referenceId === movement.referenceId
            && existing.postedBy === movement.postedBy;
          if (!sameRequest) throw new IdempotencyKeyConflictError();
          return existing;
        }
      }

      const rows = await executor.selectFrom('metal_movements').selectAll()
        .where('account_id', '=', movement.accountId).execute();
      const balance = parseWeightG(computeBalance(rows.map((row) => toMovement(row as Row))).weightG);
      const delta = parseWeightG(movement.weightG) * (movement.direction === 'debit' ? 1n : -1n);
      if (balance + delta < 0n) throw new NegativeMetalBalanceError(movement.accountId);

      await executor.insertInto('metal_movements').values({
        id: movement.id, organization_id: movement.organizationId, account_id: movement.accountId,
        direction: movement.direction, weight_g: movement.weightG, fineness: movement.fineness,
        fine_gold_equivalent_g: movement.fineGoldEquivalentG, reason: movement.reason,
        reference_type: movement.referenceType, reference_id: movement.referenceId,
        idempotency_key: movement.idempotencyKey, reversal_of_id: movement.reversalOfId,
        posted_at: movement.postedAt, posted_by: movement.postedBy, created_at: movement.createdAt,
      } as never).execute();
      return movement;
    });
  }

  async findById(organizationId: string, id: string): Promise<MetalMovement | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('metal_movements').selectAll().where('id', '=', id).executeTakeFirst());
    return row === undefined ? null : toMovement(row as Row);
  }

  async listByAccount(organizationId: string, accountId: string): Promise<MetalMovement[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('metal_movements').selectAll()
        .where('account_id', '=', accountId).orderBy('posted_at', 'asc').execute());
    return rows.map((r) => toMovement(r as Row));
  }

  async findReversalOf(organizationId: string, movementId: string): Promise<MetalMovement | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('metal_movements').selectAll()
        .where('reversal_of_id', '=', movementId).executeTakeFirst());
    return row === undefined ? null : toMovement(row as Row);
  }
}
