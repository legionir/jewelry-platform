/** Consumer Orders — repository Kysely (RLS سازمانی، گذار شرطی اتمیک). */

import type { Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withEffectiveTenant } from '../../shared/infrastructure/tenant-db.js';
import type { ConsumerOrderRepository } from '../application/orders.js';
import type { ConsumerOrder, ConsumerOrderItem, ConsumerOrderStatus, OrderPaymentMethod } from '../domain/order.js';
import { OrderError } from '../domain/errors.js';

type Db = Kysely<Database>;
type Row = Record<string, unknown>;

function iso(value: unknown): string {
  return value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString();
}
function isoOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : iso(value);
}
function parseItems(value: unknown): ConsumerOrderItem[] {
  const raw = typeof value === 'string' ? (JSON.parse(value) as unknown) : value;
  return Array.isArray(raw) ? (raw as ConsumerOrderItem[]) : [];
}

function toOrder(row: Row): ConsumerOrder {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    consumerId: String(row.consumer_id),
    number: String(row.number),
    sellerOrgId: String(row.seller_org_id),
    status: row.status as ConsumerOrderStatus,
    items: parseItems(row.items),
    totalRial: String(row.total_rial),
    note: String(row.note ?? ''),
    paymentMethod: (row.payment_method ?? null) as OrderPaymentMethod | null,
    paymentRef: row.payment_ref === null || row.payment_ref === undefined ? null : String(row.payment_ref),
    paidAt: isoOrNull(row.paid_at),
    fulfilledAt: isoOrNull(row.fulfilled_at),
    cancelledAt: isoOrNull(row.cancelled_at),
    cancelReason: row.cancel_reason === null || row.cancel_reason === undefined ? null : String(row.cancel_reason),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { code?: string; constraint?: string; cause?: unknown };
  if (candidate.code === '23505' || isUniqueViolation(candidate.cause)) return true;
  return false;
}

export class KyselyConsumerOrderRepository implements ConsumerOrderRepository {
  constructor(private readonly d: Db) {}

  async create(order: ConsumerOrder): Promise<ConsumerOrder> {
    try {
      const row = await withEffectiveTenant(this.d, order.organizationId, async (trx) =>
        (trx as unknown as Db)
          .insertInto('consumer_orders')
          .values({
            id: order.id,
            organization_id: order.organizationId,
            consumer_id: order.consumerId,
            number: order.number,
            seller_org_id: order.sellerOrgId,
            status: order.status,
            items: JSON.stringify(order.items),
            total_rial: order.totalRial,
            note: order.note,
            payment_method: order.paymentMethod,
            payment_ref: order.paymentRef,
            paid_at: order.paidAt === null ? null : new Date(order.paidAt),
            fulfilled_at: order.fulfilledAt === null ? null : new Date(order.fulfilledAt),
            cancelled_at: order.cancelledAt === null ? null : new Date(order.cancelledAt),
            cancel_reason: order.cancelReason,
            created_at: new Date(order.createdAt),
            updated_at: new Date(order.updatedAt),
          })
          .returningAll()
          .executeTakeFirstOrThrow(),
      );
      return toOrder(row as Row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new OrderError('ORDER_NUMBER_DUPLICATE', 'شمارهٔ سفارش یا کد پیگیری پرداخت تکراری است.', 409);
      }
      throw error;
    }
  }

  async findById(organizationId: string, id: string): Promise<ConsumerOrder | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db).selectFrom('consumer_orders').selectAll().where('id', '=', id).executeTakeFirst(),
    );
    return row === undefined ? null : toOrder(row as Row);
  }

  async listByConsumer(organizationId: string, consumerId: string): Promise<ConsumerOrder[]> {
    const rows = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db)
        .selectFrom('consumer_orders')
        .selectAll()
        .where('consumer_id', '=', consumerId)
        .orderBy('created_at', 'desc')
        .execute(),
    );
    return rows.map((row) => toOrder(row as Row));
  }

  async transition(
    organizationId: string,
    id: string,
    expectedFrom: readonly ConsumerOrder['status'][],
    next: ConsumerOrder,
  ): Promise<ConsumerOrder | null> {
    const row = await withEffectiveTenant(this.d, organizationId, async (trx) =>
      (trx as unknown as Db)
        .updateTable('consumer_orders')
        .set({
          status: next.status,
          payment_method: next.paymentMethod,
          payment_ref: next.paymentRef,
          paid_at: next.paidAt === null ? null : new Date(next.paidAt),
          fulfilled_at: next.fulfilledAt === null ? null : new Date(next.fulfilledAt),
          cancelled_at: next.cancelledAt === null ? null : new Date(next.cancelledAt),
          cancel_reason: next.cancelReason,
          updated_at: new Date(next.updatedAt),
        })
        .where('id', '=', id)
        .where('status', 'in', [...expectedFrom])
        .returningAll()
        .executeTakeFirst(),
    );
    return row === undefined ? null : toOrder(row as Row);
  }
}
