import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { SessionService } from './session.service';

/**
 * Retailer API client — لایه ارتباط اپ خرده‌فروش با backend واقعی.
 * صندوق/تعمیر/سفارش از namespace کیفی (/api/v1/keifi)، خرید کالا از
 * procurement و ویترین از کاتالوگ عمومی خوانده می‌شود. همه درخواست‌ها
 * هدرهای x-organization-id و x-user-id را از SessionService می‌گیرند.
 */

export interface PosTransaction {
  id: string;
  type: string;
  totalAmount: string;
  rateSnapshot?: string;
  status?: string;
}

export interface RepairOrder {
  id: string;
  kind: string;
  title: string;
  status: string;
  customer_id: string;
  weight_g?: string;
}

export interface PurchaseOrder {
  id: string;
  code: string;
  status: string;
  supplierOrganizationId: string;
  lines: Array<{ skuId: string; quantity: string; unitPriceRial?: string }>;
}

export interface PublicCatalogItem {
  sku: string;
  name: string;
  familyId?: string;
  familyName?: string;
}

@Injectable({ providedIn: 'root' })
export class RetailerApiService {
  private readonly session = inject(SessionService);
  private readonly baseUrl = environment.apiBaseUrl;

  readonly backendAvailable = true;

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {
      'x-organization-id': this.session.organizationId(),
      'x-user-id': this.session.actorId(),
      'Content-Type': 'application/json',
    };
    const res = await fetch(this.baseUrl + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.ok === false) {
      let detail = '';
      try {
        const parsed = (await res.json()) as { message?: string; error?: { message?: string } };
        if (typeof parsed.message === 'string') {
          detail = parsed.message;
        } else if (parsed.error !== undefined && typeof parsed.error.message === 'string') {
          detail = parsed.error.message;
        }
      } catch {
        // بدنه خطا JSON نیست
      }
      throw new Error('HTTP ' + res.status + ' ' + detail);
    }
    return (await res.json()) as T;
  }

  // ---- POS (keifi) ----
  async listPosTransactions(): Promise<PosTransaction[]> {
    const res = await this.request<{ items: PosTransaction[]; total: number }>(
      'GET',
      '/api/v1/keifi/pos/transactions',
    );
    return res.items;
  }

  async createPosTransaction(input: {
    type: string;
    total_amount: string;
    rate_snapshot: string;
  }): Promise<PosTransaction> {
    const res = await this.request<{ transaction: PosTransaction }>(
      'POST',
      '/api/v1/keifi/pos/transactions',
      { ...input, items: [] },
    );
    return res.transaction;
  }

  // ---- Repairs / custom orders (keifi) ----
  async listRepairOrders(): Promise<RepairOrder[]> {
    const res = await this.request<{ items: RepairOrder[]; total: number }>(
      'GET',
      '/api/v1/keifi/repair-orders',
    );
    return res.items;
  }

  async createRepairOrder(input: {
    kind: string;
    title: string;
    customer_id: string;
    weight_g: string;
    fineness: number;
    estimated_cost: string;
  }): Promise<RepairOrder> {
    const res = await this.request<{ order: RepairOrder }>(
      'POST',
      '/api/v1/keifi/repair-orders',
      { description: '', ...input },
    );
    return res.order;
  }

  async transitionRepairOrder(id: string, to: string): Promise<RepairOrder> {
    const res = await this.request<{ order: RepairOrder }>(
      'POST',
      '/api/v1/keifi/repair-orders/' + id + '/transition',
      { to },
    );
    return res.order;
  }

  // ---- Purchases (procurement) ----
  async listPurchaseOrders(): Promise<PurchaseOrder[]> {
    const res = await this.request<{ data: PurchaseOrder[]; total: number }>(
      'GET',
      '/purchase-orders?limit=200',
    );
    return res.data;
  }

  async createPurchaseOrder(input: {
    code: string;
    supplierOrganizationId: string;
    lines: Array<{ skuId: string; quantity: string; unitPriceRial: string }>;
  }): Promise<PurchaseOrder> {
    const res = await this.request<{ data: PurchaseOrder }>('POST', '/purchase-orders', input);
    return res.data;
  }

  // ---- Public catalog ----
  async searchCatalog(q: string): Promise<PublicCatalogItem[]> {
    const params = new URLSearchParams();
    const needle = q.trim();
    if (needle.length > 0) {
      params.set('q', needle);
    }
    params.set('limit', '50');
    const res = await this.request<{ items: unknown[] }>(
      'GET',
      '/catalog/public?' + params.toString(),
    );
    const raw = Array.isArray(res.items) ? res.items : [];
    return raw.map((entry) => toCatalogView(entry));
  }
}

/**
 * نگاشت projection بک‌اند ({family, design, sku, variants}) به نمای تخت
 * {sku, name, familyId} که جدول ویترین انتظار دارد.
 */
function toCatalogView(entry: unknown): PublicCatalogItem {
  if (entry !== null && typeof entry === 'object' && 'sku' in entry) {
    const e = entry as {
      sku?: { skuCode?: unknown };
      design?: { name?: unknown };
      family?: { code?: unknown; name?: unknown };
    };
    const sku = typeof e.sku?.skuCode === 'string' ? e.sku.skuCode : '';
    const name =
      typeof e.design?.name === 'string' && e.design.name.length > 0 ? e.design.name : sku;
    const familyId = typeof e.family?.code === 'string' ? e.family.code : undefined;
    const familyName = typeof e.family?.name === 'string' ? e.family.name : undefined;
    return { sku: sku, name: name, familyId: familyId, familyName: familyName };
  }
  return entry as PublicCatalogItem;
}
