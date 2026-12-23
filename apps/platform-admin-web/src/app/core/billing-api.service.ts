import { Injectable, inject } from '@angular/core';
import { AuthService } from './auth.service';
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

/**
 * Billing API client — فقط لایه ارتباط با backend (fetch).
 * هیچ منطق دامنه/مالی در این سرویس وجود ندارد.
 */
@Injectable({ providedIn: 'root' })
export class BillingApiService {
  private readonly baseUrl = environment.apiBaseUrl;
  private readonly auth = inject(AuthService);

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const init: RequestInit = { method: method, headers: this.auth.authHeaders() };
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