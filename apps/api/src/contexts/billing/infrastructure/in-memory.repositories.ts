/**
 * Billing context — پیاده‌سازی in-memory پورت‌های repository.
 *
 * برای تست‌های واحد (بدون PostgreSQL واقعی) استفاده می‌شود و دقیقاً همان
 * قرارداد پورت‌های application را پیاده می‌کند.
 */

import type { Plan } from '../domain/plan.js';
import type { Subscription, SubscriptionStatus } from '../domain/subscription.js';
import type { Invoice } from '../domain/invoice.js';
import type { Payment } from '../domain/payment.js';
import type {
  PlanRepository,
  SubscriptionRepository,
  InvoiceRepository,
  PaymentRepository,
} from '../application/ports.js';

/** repository پلن‌ها در حافظه. */
export class InMemoryPlanRepository implements PlanRepository {
  private readonly plans = new Map<string, Plan>();
  private readonly byCode = new Map<string, string>();

  async findById(id: string): Promise<Plan | null> {
    return this.plans.get(id) ?? null;
  }

  async findByCode(code: string): Promise<Plan | null> {
    const id = this.byCode.get(code);
    if (id === undefined) return null;
    return this.plans.get(id) ?? null;
  }

  async list(): Promise<Plan[]> {
    return Array.from(this.plans.values());
  }

  async listWithDuePriceChange(now: Date): Promise<Plan[]> {
    return Array.from(this.plans.values()).filter(
      (plan) =>
        plan.pendingPriceRial !== null &&
        plan.pendingPriceRial !== undefined &&
        plan.priceEffectiveAt !== null &&
        plan.priceEffectiveAt !== undefined &&
        plan.priceEffectiveAt.getTime() <= now.getTime(),
    );
  }

  async create(plan: Plan): Promise<Plan> {
    if (this.plans.has(plan.id)) {
      throw new Error(`پلن با شناسه ${plan.id} قبلاً وجود دارد.`);
    }
    if (this.byCode.has(plan.code)) {
      throw new Error(`پلن با کد ${plan.code} قبلاً وجود دارد.`);
    }
    this.plans.set(plan.id, plan);
    this.byCode.set(plan.code, plan.id);
    return plan;
  }

  async update(plan: Plan): Promise<Plan> {
    if (!this.plans.has(plan.id)) {
      throw new Error(`پلن با شناسه ${plan.id} یافت نشد.`);
    }
    this.plans.set(plan.id, plan);
    return plan;
  }
}

/** repository اشتراک‌ها در حافظه. */
export class InMemorySubscriptionRepository implements SubscriptionRepository {
  private readonly subscriptions = new Map<string, Subscription>();
  private readonly byOrganization = new Map<string, string>();

  async findById(id: string): Promise<Subscription | null> {
    return this.subscriptions.get(id) ?? null;
  }

  async findByOrganization(organizationId: string): Promise<Subscription | null> {
    const id = this.byOrganization.get(organizationId);
    if (id === undefined) return null;
    return this.subscriptions.get(id) ?? null;
  }

  async create(subscription: Subscription): Promise<Subscription> {
    if (this.subscriptions.has(subscription.id)) {
      throw new Error(`اشتراک با شناسه ${subscription.id} قبلاً وجود دارد.`);
    }
    this.subscriptions.set(subscription.id, subscription);
    this.byOrganization.set(subscription.organizationId, subscription.id);
    return subscription;
  }

  async update(subscription: Subscription): Promise<Subscription> {
    if (!this.subscriptions.has(subscription.id)) {
      throw new Error(`اشتراک با شناسه ${subscription.id} یافت نشد.`);
    }
    this.subscriptions.set(subscription.id, subscription);
    return subscription;
  }

  async listDueForLifecycle(now: Date, limit: number): Promise<Subscription[]> {
    const due: Subscription[] = [];
    for (const sub of this.subscriptions.values()) {
      const trialDue =
        sub.status === 'trial' && sub.trialEndsAt !== null && sub.trialEndsAt.getTime() <= now.getTime();
      const periodDue =
        sub.status === 'active' &&
        sub.currentPeriodEnd !== null &&
        sub.currentPeriodEnd.getTime() <= now.getTime();
      const graceDue =
        (sub.status === 'past_due' || sub.status === 'grace') &&
        sub.graceEndsAt !== null &&
        sub.graceEndsAt.getTime() <= now.getTime();
      if (trialDue || periodDue || graceDue) {
        due.push(sub);
        if (due.length >= limit) break;
      }
    }
    return due;
  }

  async listDueForRenewal(now: Date, withinDays: number, limit: number): Promise<Subscription[]> {
    const horizon = now.getTime() + withinDays * 24 * 60 * 60 * 1000;
    const due: Subscription[] = [];
    for (const sub of this.subscriptions.values()) {
      const trialDue =
        sub.status === 'trial' && sub.trialEndsAt !== null && sub.trialEndsAt.getTime() <= horizon;
      const periodDue =
        sub.status === 'active' &&
        sub.currentPeriodEnd !== null &&
        sub.currentPeriodEnd.getTime() <= horizon;
      if (trialDue || periodDue) {
        due.push(sub);
        if (due.length >= limit) break;
      }
    }
    return due;
  }

  async listByStatuses(
    statuses: readonly SubscriptionStatus[],
    limit: number,
  ): Promise<Subscription[]> {
    const result: Subscription[] = [];
    for (const sub of this.subscriptions.values()) {
      if (statuses.includes(sub.status)) {
        result.push(sub);
        if (result.length >= limit) break;
      }
    }
    return result;
  }
}

/** repository فاکتور‌ها در حافظه. */
export class InMemoryInvoiceRepository implements InvoiceRepository {
  private readonly invoices = new Map<string, Invoice>();
  private readonly byNumber = new Map<string, string>();
  private readonly byOrganization = new Map<string, string[]>();
  private readonly bySubscription = new Map<string, string[]>();

  async findById(id: string): Promise<Invoice | null> {
    return this.invoices.get(id) ?? null;
  }

  async findByNumber(number: string): Promise<Invoice | null> {
    const id = this.byNumber.get(number);
    if (id === undefined) return null;
    return this.invoices.get(id) ?? null;
  }

  async findByOrganization(organizationId: string): Promise<Invoice[]> {
    const ids = this.byOrganization.get(organizationId) ?? [];
    return ids.map((id) => this.invoices.get(id)!).filter(Boolean);
  }

  async findBySubscription(subscriptionId: string): Promise<Invoice[]> {
    const ids = this.bySubscription.get(subscriptionId) ?? [];
    return ids.map((id) => this.invoices.get(id)!).filter(Boolean);
  }

  async create(invoice: Invoice): Promise<Invoice> {
    if (this.invoices.has(invoice.id)) {
      throw new Error(`فاکتور با شناسه ${invoice.id} قبلاً وجود دارد.`);
    }
    if (this.byNumber.has(invoice.number)) {
      throw new Error(`فاکتور با شماره ${invoice.number} قبلاً وجود دارد.`);
    }
    this.invoices.set(invoice.id, invoice);
    this.byNumber.set(invoice.number, invoice.id);
    const orgIds = this.byOrganization.get(invoice.organizationId) ?? [];
    orgIds.push(invoice.id);
    this.byOrganization.set(invoice.organizationId, orgIds);
    const subIds = this.bySubscription.get(invoice.subscriptionId) ?? [];
    subIds.push(invoice.id);
    this.bySubscription.set(invoice.subscriptionId, subIds);
    return invoice;
  }

  async update(invoice: Invoice): Promise<Invoice> {
    if (!this.invoices.has(invoice.id)) {
      throw new Error(`فاکتور با شناسه ${invoice.id} یافت نشد.`);
    }
    this.invoices.set(invoice.id, invoice);
    return invoice;
  }
  async listForRevenueReport(from: Date, to: Date): Promise<Invoice[]> {
    return [...this.invoices.values()].filter((inv) => {
      if (inv.status === 'paid') {
        const at = inv.paidAt ?? inv.updatedAt;
        return at.getTime() >= from.getTime() && at.getTime() < to.getTime();
      }
      return inv.status === 'issued' || inv.status === 'overdue';
    });
  }

}

/** repository پرداخت‌ها در حافظه. */
export class InMemoryPaymentRepository implements PaymentRepository {
  private readonly payments = new Map<string, Payment>();
  private readonly byInvoice = new Map<string, string[]>();

  async findById(id: string): Promise<Payment | null> {
    return this.payments.get(id) ?? null;
  }

  async findByInvoice(invoiceId: string): Promise<Payment[]> {
    const ids = this.byInvoice.get(invoiceId) ?? [];
    return ids.map((id) => this.payments.get(id)!).filter(Boolean);
  }

  async findByGatewayRef(gatewayRef: string): Promise<Payment | null> {
    for (const payment of this.payments.values()) {
      if (payment.gatewayRef === gatewayRef) {
        return payment;
      }
    }
    return null;
  }

  async create(payment: Payment): Promise<Payment> {
    if (this.payments.has(payment.id)) {
      throw new Error(`پرداخت با شناسه ${payment.id} قبلاً وجود دارد.`);
    }
    this.payments.set(payment.id, payment);
    const ids = this.byInvoice.get(payment.invoiceId) ?? [];
    ids.push(payment.id);
    this.byInvoice.set(payment.invoiceId, ids);
    return payment;
  }

  async update(payment: Payment): Promise<Payment> {
    if (!this.payments.has(payment.id)) {
      throw new Error(`پرداخت با شناسه ${payment.id} یافت نشد.`);
    }
    this.payments.set(payment.id, payment);
    return payment;
  }

  async listFailed(limit: number): Promise<Payment[]> {
    return [...this.payments.values()]
      .filter((payment) => payment.status === 'failed')
      .sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime())
      .slice(0, Math.max(0, limit));
  }
}

/** درگاه پرداخت Fake در حافظه (برای routes). */
export { FakePaymentGateway } from './fake-payment-gateway.js';
