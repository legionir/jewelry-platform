/**
 * Billing context — پیاده‌سازی Kysely پورت‌های repository (جداول 007_billing).
 *
 * نکات امنیتی:
 * - هیچ ورودی کاربر با string interpolation در SQL جایگذاری نمی‌شود.
 * - جداول tenant-scoped (subscriptions/invoices/payments) فقط داخل `withTenant`
 *   اجرا می‌شوند. متدهایی که خودشان سازمان را نمی‌گیرند (مثل findById) از
 *   context سازمانی درخواست (AsyncLocalStorage) استفاده می‌کنند.
 */

import { sql, type Kysely } from 'kysely';
import type { Database } from '@jip/database';
import { withTenant } from '@jip/database';
import { withEffectiveTenant, withPlatformScope } from '../../shared/infrastructure/tenant-db.js';

import type { Plan } from '../domain/plan.js';
import type { Subscription } from '../domain/subscription.js';
import type { Invoice } from '../domain/invoice.js';
import type { Payment } from '../domain/payment.js';
import type {
  PlanRepository,
  SubscriptionRepository,
  InvoiceRepository,
  PaymentRepository,
} from '../application/ports.js';

function toPlan(row: unknown): Plan {
  const r = row as Record<string, unknown>;
  return {
    id: String(r.id),
    code: String(r.code),
    name: String(r.name),
    priceRial: Number(r.price_rial),
    billingCycle: r.billing_cycle as 'monthly' | 'yearly',
    trialDays: Number(r.trial_days),
    isActive: Boolean(r.is_active),
    features: (r.features as string[]) ?? [],
    limits: (r.limits as Plan['limits']) ?? {},
    pendingPriceRial:
      r.pending_price_rial !== null && r.pending_price_rial !== undefined
        ? Number(r.pending_price_rial)
        : null,
    priceEffectiveAt:
      r.price_effective_at !== null && r.price_effective_at !== undefined
        ? new Date(String(r.price_effective_at))
        : null,
    createdAt: new Date(String(r.created_at)),
    updatedAt: new Date(String(r.updated_at)),
  };
}

function toSubscription(row: unknown): Subscription {
  const r = row as Record<string, unknown>;
  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    planId: String(r.plan_id),
    status: r.status as Subscription['status'],
    startedAt: r.started_at ? new Date(String(r.started_at)) : null,
    currentPeriodStart: r.current_period_start ? new Date(String(r.current_period_start)) : null,
    currentPeriodEnd: r.current_period_end ? new Date(String(r.current_period_end)) : null,
    trialEndsAt: r.trial_ends_at ? new Date(String(r.trial_ends_at)) : null,
    graceEndsAt: r.grace_ends_at ? new Date(String(r.grace_ends_at)) : null,
    canceledAt: r.canceled_at ? new Date(String(r.canceled_at)) : null,
    suspendedAt: r.suspended_at ? new Date(String(r.suspended_at)) : null,
    cancelAtPeriodEnd: Boolean(r.cancel_at_period_end),
    ...(r.price_rial !== null && r.price_rial !== undefined ? { priceRial: Number(r.price_rial) } : {}),
    createdAt: new Date(String(r.created_at)),
    updatedAt: new Date(String(r.updated_at)),
  };
}

/** repository پلن‌ها روی Kysely (جدول plans — سطح پلتفرم). */
export class KyselyPlanRepository implements PlanRepository {
  constructor(private readonly db: Kysely<Database>) {}

  private get d() {
    return this.db as any;
  }

  async findById(id: string): Promise<Plan | null> {
    const row = await this.d
      .selectFrom('plans')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();
    return row === undefined ? null : toPlan(row);
  }

  async findByCode(code: string): Promise<Plan | null> {
    const row = await this.d
      .selectFrom('plans')
      .selectAll()
      .where('code', '=', code)
      .executeTakeFirst();
    return row === undefined ? null : toPlan(row);
  }

  async list(): Promise<Plan[]> {
    const rows = await this.d.selectFrom('plans').selectAll().execute();
    return rows.map(toPlan);
  }

  /**
   * پلن‌هایی که قیمت زمان‌بندی‌شده‌شان سررسید شده است (جدول plans سطح پلتفرم
   * است و RLS سازمانی ندارد).
   */
  async listWithDuePriceChange(now: Date): Promise<Plan[]> {
    const rows = await this.d
      .selectFrom('plans')
      .selectAll()
      .where('pending_price_rial', 'is not', null)
      .where('price_effective_at', 'is not', null)
      .where('price_effective_at', '<=', now)
      .execute();
    return rows.map(toPlan);
  }

  async create(plan: Plan): Promise<Plan> {
    await this.d
      .insertInto('plans')
      .values({
        id: plan.id,
        code: plan.code,
        name: plan.name,
        price_rial: String(plan.priceRial),
        billing_cycle: plan.billingCycle,
        trial_days: plan.trialDays,
        is_active: plan.isActive,
        features: JSON.stringify(plan.features),
        limits: JSON.stringify(plan.limits),
        created_at: plan.createdAt,
        updated_at: plan.updatedAt,
      })
      .execute();
    return plan;
  }

  async update(plan: Plan): Promise<Plan> {
    await this.d
      .updateTable('plans')
      .set({
        code: plan.code,
        name: plan.name,
        price_rial: String(plan.priceRial),
        billing_cycle: plan.billingCycle,
        trial_days: plan.trialDays,
        is_active: plan.isActive,
        features: JSON.stringify(plan.features),
        limits: JSON.stringify(plan.limits),
        pending_price_rial:
          plan.pendingPriceRial === null || plan.pendingPriceRial === undefined
            ? null
            : String(plan.pendingPriceRial),
        price_effective_at: plan.priceEffectiveAt ?? null,
        updated_at: plan.updatedAt,
      })
      .where('id', '=', plan.id)
      .execute();
    return plan;
  }
}

/** repository اشتراک‌ها روی Kysely (جدول subscriptions — tenant-scoped). */
export class KyselySubscriptionRepository implements SubscriptionRepository {
  constructor(private readonly db: Kysely<Database>) {}

  private get d() {
    return this.db as any;
  }

  async findById(id: string): Promise<Subscription | null> {
    const row = await withEffectiveTenant(this.d, null, async (trx: any) => {
      return trx.selectFrom('subscriptions').selectAll().where('id', '=', id).executeTakeFirst();
    });
    return row === undefined ? null : toSubscription(row);
  }

  async findByOrganization(organizationId: string): Promise<Subscription | null> {
    const row = await withTenant(this.d, organizationId, async (trx: any) => {
      return trx
        .selectFrom('subscriptions')
        .selectAll()
        .where('organization_id', '=', organizationId)
        .executeTakeFirst();
    });
    return row === undefined ? null : toSubscription(row);
  }

  async create(subscription: Subscription): Promise<Subscription> {
    await withTenant(this.d, subscription.organizationId, async (trx: any) => {
      await trx
        .insertInto('subscriptions')
        .values({
          id: subscription.id,
          organization_id: subscription.organizationId,
          plan_id: subscription.planId,
          status: subscription.status,
          started_at: subscription.startedAt,
          current_period_start: subscription.currentPeriodStart,
          current_period_end: subscription.currentPeriodEnd,
          trial_ends_at: subscription.trialEndsAt,
          grace_ends_at: subscription.graceEndsAt,
          canceled_at: subscription.canceledAt,
          suspended_at: subscription.suspendedAt,
          cancel_at_period_end: subscription.cancelAtPeriodEnd === true,
          price_rial: subscription.priceRial !== undefined ? String(subscription.priceRial) : null,
          created_at: subscription.createdAt,
          updated_at: subscription.updatedAt,
        })
        .execute();
    });
    return subscription;
  }

  async update(subscription: Subscription): Promise<Subscription> {
    await withTenant(this.d, subscription.organizationId, async (trx: any) => {
      await trx
        .updateTable('subscriptions')
        .set({
          status: subscription.status,
          started_at: subscription.startedAt,
          current_period_start: subscription.currentPeriodStart,
          current_period_end: subscription.currentPeriodEnd,
          trial_ends_at: subscription.trialEndsAt,
          grace_ends_at: subscription.graceEndsAt,
          canceled_at: subscription.canceledAt,
          suspended_at: subscription.suspendedAt,
          cancel_at_period_end: subscription.cancelAtPeriodEnd === true,
          ...(subscription.priceRial !== undefined ? { price_rial: String(subscription.priceRial) } : {}),
          updated_at: subscription.updatedAt,
        })
        .where('id', '=', subscription.id)
        .execute();
    });
    return subscription;
  }

  async listDueForLifecycle(now: Date, limit: number): Promise<Subscription[]> {
    // ارزیابی چرخه حیات یک عملیات سراسری پلتفرم است؛ بدون tenant اجرا می‌شود.
    const rows = await withEffectiveTenant(this.d, null, async (trx: any) => {
      return trx
        .selectFrom('subscriptions')
        .selectAll()
        .where((eb: any) =>
          eb.or([
            eb.and([eb('status', '=', 'trial'), eb('trial_ends_at', '<=', now)]),
            eb.and([eb('status', '=', 'active'), eb('current_period_end', '<=', now)]),
            eb.and([eb('status', 'in', ['past_due', 'grace']), eb('grace_ends_at', '<=', now)]),
          ]),
        )
        .orderBy('updated_at', 'asc')
        .limit(limit)
        .execute();
    });
    return rows.map((row: any) => toSubscription(row));
  }

  async listDueForRenewal(now: Date, withinDays: number, limit: number): Promise<Subscription[]> {
    const horizon = new Date(now.getTime() + withinDays * 24 * 60 * 60 * 1000);
    const rows = await withEffectiveTenant(this.d, null, async (trx: any) => {
      return trx
        .selectFrom('subscriptions')
        .selectAll()
        .where((eb: any) =>
          eb.or([
            eb.and([eb('status', '=', 'trial'), eb('trial_ends_at', '<=', horizon)]),
            eb.and([eb('status', '=', 'active'), eb('current_period_end', '<=', horizon)]),
          ]),
        )
        .orderBy('current_period_end', 'asc')
        .limit(limit)
        .execute();
    });
    return rows.map((row: any) => toSubscription(row));
  }

  async listByStatuses(
    statuses: readonly Subscription['status'][],
    limit: number,
  ): Promise<Subscription[]> {
    if (statuses.length === 0) return [];
    const rows = await withEffectiveTenant(this.d, null, async (trx: any) => {
      return trx
        .selectFrom('subscriptions')
        .selectAll()
        .where('status', 'in', [...statuses])
        .limit(limit)
        .execute();
    });
    return rows.map((row: any) => toSubscription(row));
  }
}

function toInvoice(row: unknown): Invoice {
  const r = row as Record<string, unknown>;
  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    subscriptionId: String(r.subscription_id),
    number: String(r.number),
    amountRial: Number(r.amount_rial),
    status: r.status as Invoice['status'],
    issuedAt: r.issued_at ? new Date(String(r.issued_at)) : null,
    dueAt: r.due_at ? new Date(String(r.due_at)) : null,
    paidAt: r.paid_at ? new Date(String(r.paid_at)) : null,
    paymentId: r.payment_id ? String(r.payment_id) : null,
    createdAt: new Date(String(r.created_at)),
    updatedAt: new Date(String(r.updated_at)),
  };
}

function toPayment(row: unknown): Payment {
  const r = row as Record<string, unknown>;
  return {
    id: String(r.id),
    invoiceId: String(r.invoice_id),
    amountRial: Number(r.amount_rial),
    status: r.status as Payment['status'],
    gatewayRef: String(r.gateway_ref),
    createdAt: new Date(String(r.created_at)),
    updatedAt: new Date(String(r.updated_at)),
  };
}

/** repository فاکتور‌ها روی Kysely (جدول invoices — tenant-scoped). */
export class KyselyInvoiceRepository implements InvoiceRepository {
  constructor(private readonly db: Kysely<Database>) {}

  private get d() {
    return this.db as any;
  }

  async findById(id: string): Promise<Invoice | null> {
    const row = await withEffectiveTenant(this.d, null, async (trx: any) => {
      return trx.selectFrom('invoices').selectAll().where('id', '=', id).executeTakeFirst();
    });
    return row === undefined ? null : toInvoice(row);
  }

  async findByNumber(number: string): Promise<Invoice | null> {
    const row = await withEffectiveTenant(this.d, null, async (trx: any) => {
      return trx.selectFrom('invoices').selectAll().where('number', '=', number).executeTakeFirst();
    });
    return row === undefined ? null : toInvoice(row);
  }

  async findByOrganization(organizationId: string): Promise<Invoice[]> {
    const rows = await withTenant(this.d, organizationId, async (trx: any) => {
      return trx
        .selectFrom('invoices')
        .selectAll()
        .where('organization_id', '=', organizationId)
        .execute();
    });
    return rows.map(toInvoice);
  }

  async findBySubscription(subscriptionId: string): Promise<Invoice[]> {
    const rows = await withEffectiveTenant(this.d, null, async (trx: any) => {
      return trx.selectFrom('invoices').selectAll().where('subscription_id', '=', subscriptionId).execute();
    });
    return rows.map(toInvoice);
  }

  async create(invoice: Invoice): Promise<Invoice> {
    await withTenant(this.d, invoice.organizationId, async (trx: any) => {
      await trx
        .insertInto('invoices')
        .values({
          id: invoice.id,
          organization_id: invoice.organizationId,
          subscription_id: invoice.subscriptionId,
          number: invoice.number,
          amount_rial: String(invoice.amountRial),
          status: invoice.status,
          issued_at: invoice.issuedAt,
          due_at: invoice.dueAt,
          paid_at: invoice.paidAt,
          payment_id: invoice.paymentId,
          created_at: invoice.createdAt,
          updated_at: invoice.updatedAt,
        })
        .execute();
    });
    return invoice;
  }

  async nextSequence(): Promise<number> {
    const result = await sql<{ next: string }>`SELECT nextval('invoice_number_seq') AS next`.execute(this.d);
    return Number(result.rows[0]?.next ?? 1);
  }

  async listForRevenueReport(from: Date, to: Date): Promise<Invoice[]> {
    const rows = await withEffectiveTenant(this.d, null, async (trx: any) => {
      return trx
        .selectFrom('invoices')
        .selectAll()
        .where((eb: any) =>
          eb.or([
            eb.and([
              eb('status', '=', 'paid'),
              eb('paid_at', '>=', from),
              eb('paid_at', '<', to),
            ]),
            eb('status', 'in', ['issued', 'overdue']),
          ]),
        )
        .execute();
    });
    return rows.map((row: any) => toInvoice(row));
  }

  async update(invoice: Invoice): Promise<Invoice> {
    await withTenant(this.d, invoice.organizationId, async (trx: any) => {
      await trx
        .updateTable('invoices')
        .set({
          number: invoice.number,
          amount_rial: String(invoice.amountRial),
          status: invoice.status,
          issued_at: invoice.issuedAt,
          due_at: invoice.dueAt,
          paid_at: invoice.paidAt,
          payment_id: invoice.paymentId,
          updated_at: invoice.updatedAt,
        })
        .where('id', '=', invoice.id)
        .execute();
    });
    return invoice;
  }
}

/** repository پرداخت‌ها روی Kysely (جدول payments — tenant-scoped). */
export class KyselyPaymentRepository implements PaymentRepository {
  constructor(private readonly db: Kysely<Database>) {}

  private get d() {
    return this.db as any;
  }

  async findById(id: string): Promise<Payment | null> {
    const row = await withEffectiveTenant(this.d, null, async (trx: any) => {
      return trx.selectFrom('payments').selectAll().where('id', '=', id).executeTakeFirst();
    });
    return row === undefined ? null : toPayment(row);
  }

  async findByInvoice(invoiceId: string): Promise<Payment[]> {
    const rows = await withEffectiveTenant(this.d, null, async (trx: any) => {
      return trx.selectFrom('payments').selectAll().where('invoice_id', '=', invoiceId).execute();
    });
    return rows.map(toPayment);
  }

  async findByGatewayRef(gatewayRef: string): Promise<Payment | null> {
    const row = await withEffectiveTenant(this.d, null, async (trx: any) => {
      return trx.selectFrom('payments').selectAll().where('gateway_ref', '=', gatewayRef).executeTakeFirst();
    });
    return row === undefined ? null : toPayment(row);
  }

  /** بین‌سازمانی (worker تلاش مجدد) — فقط با withPlatformScope. */
  async listFailed(limit: number): Promise<Payment[]> {
    const rows = await withPlatformScope(this.d, async (trx: any) => {
      return trx
        .selectFrom('payments')
        .selectAll()
        .where('status', '=', 'failed')
        .orderBy('updated_at', 'asc')
        .limit(Math.max(0, limit))
        .execute();
    });
    return rows.map(toPayment);
  }

  async create(payment: Payment): Promise<Payment> {
    await withEffectiveTenant(this.d, null, async (trx: any) => {
      await trx
        .insertInto('payments')
        .values({
          id: payment.id,
          invoice_id: payment.invoiceId,
          amount_rial: String(payment.amountRial),
          status: payment.status,
          gateway_ref: payment.gatewayRef,
          created_at: payment.createdAt,
          updated_at: payment.updatedAt,
        })
        .execute();
    });
    return payment;
  }

  async update(payment: Payment): Promise<Payment> {
    await withEffectiveTenant(this.d, null, async (trx: any) => {
      await trx
        .updateTable('payments')
        .set({
          amount_rial: String(payment.amountRial),
          status: payment.status,
          gateway_ref: payment.gatewayRef,
          updated_at: payment.updatedAt,
        })
        .where('id', '=', payment.id)
        .execute();
    });
    return payment;
  }
}

