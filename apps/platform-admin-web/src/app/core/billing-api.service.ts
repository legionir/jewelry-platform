import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

export interface Plan {
  id: string;
  code: string;
  name: string;
  priceRial: number;
  billingCycle: 'monthly' | 'yearly';
  trialDays: number;
  isActive: boolean;
  features: readonly string[];
  limits: {
    maxUsers?: number;
    maxLocations?: number;
    maxSkus?: number;
    maxMonthlyOrders?: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface CreatePlanInput {
  code: string;
  name: string;
  priceRial: number;
  billingCycle: 'monthly' | 'yearly';
  trialDays?: number;
  features?: string[];
  limits?: {
    maxUsers?: number;
    maxLocations?: number;
    maxSkus?: number;
    maxMonthlyOrders?: number;
  };
}

export interface Subscription {
  id: string;
  organizationId: string;
  planId: string;
  status: string;
  startedAt: Date | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  trialEndsAt: Date | null;
  graceEndsAt: Date | null;
  canceledAt: Date | null;
  suspendedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface Invoice {
  id: string;
  organizationId: string;
  subscriptionId: string;
  number: string;
  amountRial: number;
  status: 'draft' | 'issued' | 'paid' | 'void' | 'overdue';
  issuedAt: Date | null;
  dueAt: Date | null;
  paidAt: Date | null;
  paymentId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface InitiatePaymentOutput {
  gatewayRef: string;
  paymentId: string;
  redirectUrl?: string;
}

export interface SubscriptionEventInput {
  subscriptionId: string;
  event: string;
  billingCycle?: 'monthly' | 'yearly';
}

/**
 * Billing API client — فقط لایه ارتباط با backend.
 * هیچ منطق دامنه/مالی در این سرویس وجود ندارد.
 * baseUrl از environment خوانده می‌شود.
 */
@Injectable({ providedIn: 'root' })
export class BillingApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  // --- پلن‌ها ---

  async listPlans(): Promise<Plan[]> {
    return firstValueFrom(this.http.get<Plan[]>(`${this.baseUrl}/plans`));
  }

  async getPlan(id: string): Promise<Plan> {
    return firstValueFrom(this.http.get<Plan>(`${this.baseUrl}/plans/${id}`));
  }

  async createPlan(input: CreatePlanInput): Promise<Plan> {
    return firstValueFrom(this.http.post<Plan>(`${this.baseUrl}/plans`, input));
  }

  // --- اشتراک‌ها ---

  async getSubscription(organizationId: string): Promise<Subscription | null> {
    return firstValueFrom(
      this.http.get<Subscription | null>(`${this.baseUrl}/organizations/${organizationId}/subscription`),
    );
  }

  async handleSubscriptionEvent(input: SubscriptionEventInput): Promise<Subscription> {
    return firstValueFrom(
      this.http.post<Subscription>(`${this.baseUrl}/organizations/${input.subscriptionId}/subscription/events`, {
        event: input.event,
        billingCycle: input.billingCycle,
      }),
    );
  }

  async cancelSubscription(subscriptionId: string): Promise<Subscription> {
    return firstValueFrom(
      this.http.post<Subscription>(`${this.baseUrl}/organizations/${subscriptionId}/subscription/cancel`, {}),
    );
  }

  async reactivateSubscription(
    subscriptionId: string,
    billingCycle?: 'monthly' | 'yearly',
  ): Promise<Subscription> {
    return firstValueFrom(
      this.http.post<Subscription>(`${this.baseUrl}/organizations/${subscriptionId}/subscription/reactivate`, {
        billingCycle,
      }),
    );
  }

  // --- فاکتور‌ها ---

  async listInvoices(organizationId: string): Promise<Invoice[]> {
    return firstValueFrom(
      this.http.get<Invoice[]>(`${this.baseUrl}/invoices?organizationId=${organizationId}`),
    );
  }

  async getInvoice(id: string): Promise<Invoice> {
    return firstValueFrom(this.http.get<Invoice>(`${this.baseUrl}/invoices/${id}`));
  }

  async initiatePayment(invoiceId: string): Promise<InitiatePaymentOutput> {
    return firstValueFrom(
      this.http.post<InitiatePaymentOutput>(`${this.baseUrl}/invoices/${invoiceId}/pay`, {}),
    );
  }

  async voidInvoice(id: string): Promise<Invoice> {
    return firstValueFrom(this.http.post<Invoice>(`${this.baseUrl}/invoices/${id}/void`, {}));
  }
}
