import { Injectable, inject } from '@angular/core';
import { AuthService } from './auth.service';
import { PlatformApiService } from './platform-api.service';
import { environment } from '../../environments/environment';

/** نمای پلن اشتراک (تاریخ‌ها رشته ISO از JSON). */
export interface Plan {
  id: string;
  code: string;
  name: string;
  priceRial: number;
  billingCycle: 'monthly' | 'yearly';
  trialDays: number;
  isActive: boolean;
  features: string[];
  limits: { maxUsers?: number; maxLocations?: number; maxSkus?: number; maxMonthlyOrders?: number };
  createdAt: string;
  updatedAt: string;
}

export interface CreatePlanInput {
  code: string;
  name: string;
  priceRial: number;
  billingCycle: 'monthly' | 'yearly';
  trialDays?: number;
  features?: string[];
  limits?: { maxUsers?: number; maxLocations?: number; maxSkus?: number; maxMonthlyOrders?: number };
}

/** نمای اشتراک سازمان. */
export interface Subscription {
  id: string;
  organizationId: string;
  planId: string;
  status: string;
  startedAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  trialEndsAt: string | null;
  graceEndsAt: string | null;
  canceledAt: string | null;
  suspendedAt: string | null;
  createdAt: string;
  updatedAt: string;
  // فیلدهای اختیاری که API/اسنپ‌شات ممکن است برگرداند.
  cancelAtPeriodEnd?: boolean;
  priceRial?: number | null;
  planName?: string;
  billingCycle?: 'monthly' | 'yearly';
}

/** نمای فاکتور اشتراک. */
export interface Invoice {
  id: string;
  organizationId: string;
  subscriptionId: string;
  number: string;
  amountRial: number;
  status: 'draft' | 'issued' | 'paid' | 'void' | 'overdue';
  issuedAt: string | null;
  dueAt: string | null;
  paidAt: string | null;
  paymentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InitiatePaymentOutput {
  gatewayRef: string;
  paymentId: string;
  redirectUrl?: string;
}

export interface SubscriptionEventInput {
  organizationId: string;
  event: string;
  billingCycle?: 'monthly' | 'yearly';
}

/** گزارش درآمد پلتفرم — خروجی `GET /billing/revenue` (نیازمند هدر `x-platform-key`). */
export interface RevenueReport {
  from: string;
  to: string;
  mrrRial: number;
  arrRial: number;
  collectedRial: number;
  outstandingRial: number;
  overdueCount: number;
  counts: {
    active: number;
    trial: number;
    pastDue: number;
    grace: number;
    suspended: number;
    canceled: number;
    expired: number;
  };
}

/**
 * Billing API client — فقط لایه ارتباط با backend (fetch).
 * هیچ منطق دامنه/مالی در این سرویس وجود ندارد.
 */
@Injectable({ providedIn: 'root' })
export class BillingApiService {
  private readonly baseUrl = environment.apiBaseUrl;
  private readonly auth = inject(AuthService);
  private readonly platform = inject(PlatformApiService);

  /** هدرهای مشترک: JWT ادمین + کلید پلتفرم (مسیرهای billing حساس با آن محافظت می‌شوند). */
  private headers(): Record<string, string> {
    const headers = this.auth.authHeaders();
    const key = this.platform.platformKey();
    if (key.length > 0) {
      headers['x-platform-key'] = key;
    }
    return headers;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const init: RequestInit = { method: method, headers: this.headers() };
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await fetch(this.baseUrl + path, init);
    if (res.status === 404) {
      throw new Error('HTTP 404');
    }
    if (res.ok === false) {
      let detail = '';
      try {
        const parsed = (await res.json()) as { message?: string; error?: { message?: string } };
        if (typeof parsed.message === 'string') {
          detail = ' ' + parsed.message;
        } else {
          const nested = parsed.error;
          if (nested !== undefined) {
            if (typeof nested.message === 'string') {
              detail = ' ' + nested.message;
            }
          }
        }
      } catch {
        detail = '';
      }
      throw new Error('HTTP ' + res.status + detail);
    }
    return (await res.json()) as T;
  }

  /**
   * گزارش درآمد پلتفرم در بازه [from, to). تاریخ‌ها به‌صورت ISO (YYYY-MM-DD) یا Date.
   * بدون بازه، سرور از ابتدای ماه جاری تا اکنون گزارش می‌دهد.
   */
  async getRevenue(from?: string, to?: string): Promise<RevenueReport> {
    const query: string[] = [];
    if (from !== undefined && from.length > 0) query.push('from=' + encodeURIComponent(from));
    if (to !== undefined && to.length > 0) query.push('to=' + encodeURIComponent(to));
    const qs = query.length > 0 ? '?' + query.join('&') : '';
    return this.request<RevenueReport>('GET', '/billing/revenue' + qs);
  }

  async listPlans(): Promise<Plan[]> {
    return this.request<Plan[]>('GET', '/plans');
  }

  async getPlan(id: string): Promise<Plan> {
    return this.request<Plan>('GET', '/plans/' + encodeURIComponent(id));
  }

  async createPlan(input: CreatePlanInput): Promise<Plan> {
    return this.request<Plan>('POST', '/plans', input);
  }

  async createSubscription(organizationId: string, planId: string, startAsTrial?: boolean): Promise<Subscription> {
    const body: Record<string, unknown> = { planId: planId };
    if (startAsTrial !== undefined) {
      body['startAsTrial'] = startAsTrial;
    }
    const path = '/organizations/' + encodeURIComponent(organizationId) + '/subscription';
    return this.request<Subscription>('POST', path, body);
  }

  async getSubscription(organizationId: string): Promise<Subscription | null> {
    const path = '/organizations/' + encodeURIComponent(organizationId) + '/subscription';
    try {
      return await this.request<Subscription>('GET', path);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'HTTP 404') {
          return null;
        }
      }
      throw err;
    }
  }

  async handleSubscriptionEvent(input: SubscriptionEventInput): Promise<Subscription> {
    const body: Record<string, unknown> = { event: input.event };
    if (input.billingCycle !== undefined) {
      body['billingCycle'] = input.billingCycle;
    }
    const path = '/organizations/' + encodeURIComponent(input.organizationId) + '/subscription/events';
    return this.request<Subscription>('POST', path, body);
  }

  async cancelSubscription(organizationId: string): Promise<Subscription> {
    const path = '/organizations/' + encodeURIComponent(organizationId) + '/subscription/cancel';
    return this.request<Subscription>('POST', path, {});
  }

  async reactivateSubscription(organizationId: string, billingCycle?: 'monthly' | 'yearly'): Promise<Subscription> {
    const body: Record<string, unknown> = {};
    if (billingCycle !== undefined) {
      body['billingCycle'] = billingCycle;
    }
    const path = '/organizations/' + encodeURIComponent(organizationId) + '/subscription/reactivate';
    return this.request<Subscription>('POST', path, body);
  }

  async issueInvoice(input: { organizationId: string; subscriptionId: string; amountRial: number; dueAt?: string }): Promise<Invoice> {
    const body: Record<string, unknown> = {
      organizationId: input.organizationId,
      subscriptionId: input.subscriptionId,
      amountRial: input.amountRial,
    };
    if (input.dueAt !== undefined) {
      body['dueAt'] = input.dueAt;
    }
    return this.request<Invoice>('POST', '/invoices', body);
  }

  async listInvoices(organizationId: string): Promise<Invoice[]> {
    const path = '/invoices?organizationId=' + encodeURIComponent(organizationId);
    return this.request<Invoice[]>('GET', path);
  }

  async getInvoice(id: string): Promise<Invoice> {
    return this.request<Invoice>('GET', '/invoices/' + encodeURIComponent(id));
  }

  async initiatePayment(invoiceId: string): Promise<InitiatePaymentOutput> {
    const path = '/invoices/' + encodeURIComponent(invoiceId) + '/pay';
    return this.request<InitiatePaymentOutput>('POST', path, {});
  }

  async voidInvoice(id: string): Promise<Invoice> {
    const path = '/invoices/' + encodeURIComponent(id) + '/void';
    return this.request<Invoice>('POST', path, {});
  }
}