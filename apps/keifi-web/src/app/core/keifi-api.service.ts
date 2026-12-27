import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { SessionService } from './session.service';
import { SubscriptionInactiveStore } from '@jip/subscription-banner';
import { AuthService } from './auth.service';

/**
 * Keifi API client — لایه ارتباط اپ کیفی با backend.
 * همه endpointها واقعی‌اند (namespace /api/v1/keifi) و با هدرهای
 * x-organization-id و x-user-id سازمان/کاربر جاری صدا زده می‌شوند.
 */

export interface TradeTemplate {
  id: string;
  code: string;
  title: string;
  active: boolean;
}

export interface Trade {
  id: string;
  templateId: string;
  title: string;
  status: string;
  declaredWeightG: string;
  declaredFineness: number;
  createdAt?: string;
}

export interface Delivery {
  id: string;
  trade_id: string;
  status: string;
  weight_g: string;
  fineness: number;
}

export interface PosTransaction {
  id: string;
  type: string;
  totalAmount: string;
  rateSnapshot?: string;
  status?: string;
  createdAt?: string;
}

export interface RepairOrder {
  id: string;
  kind: string;
  title: string;
  status: string;
  customer_id: string;
  createdAt?: string;
}

export interface StoredFileMeta {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  isPrivate: boolean;
  uploadedAt: string;
}

@Injectable({ providedIn: 'root' })
export class KeifiApiService {
  private readonly session = inject(SessionService);
  private readonly auth = inject(AuthService);
  private readonly subscriptionInactive = inject(SubscriptionInactiveStore);
  private readonly baseUrl = environment.apiBaseUrl;
  private readonly prefix = '/api/v1/keifi';

  readonly backendAvailable = true;

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = this.auth.authHeaders();
    const init: RequestInit = { method, headers };
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await fetch(this.baseUrl + path, init);
    if (res.ok === false) {
      let detail = '';
      let code = '';
      try {
        const parsed = (await res.json()) as {
          message?: string;
          error?: { message?: string; code?: string };
        };
        if (typeof parsed.message === 'string') {
          detail = parsed.message;
        } else if (parsed.error !== undefined && typeof parsed.error.message === 'string') {
          detail = parsed.error.message;
        }
        if (parsed.error !== undefined && typeof parsed.error.code === 'string') {
          code = parsed.error.code;
        }
      } catch {
        // بدنه خطا JSON نیست
      }
      if (code === 'SUBSCRIPTION_INACTIVE') {
        this.subscriptionInactive.notifyInactive(detail === '' ? null : detail);
      }
      throw new Error('HTTP ' + res.status + ' ' + detail);
    }
    return (await res.json()) as T;
  }

  // ---- Trade templates ----
  async listTemplates(): Promise<TradeTemplate[]> {
    const res = await this.request<{ items: TradeTemplate[]; total: number }>(
      'GET',
      this.prefix + '/trade-templates',
    );
    return res.items;
  }

  async createTemplate(input: { code: string; title: string }): Promise<TradeTemplate> {
    const res = await this.request<{ template: TradeTemplate }>(
      'POST',
      this.prefix + '/trade-templates',
      { code: input.code, title: input.title, fields: [], active: true },
    );
    return res.template;
  }

  // ---- Trades ----
  async listTrades(): Promise<Trade[]> {
    const res = await this.request<{ items: Trade[]; total: number }>(
      'GET',
      this.prefix + '/trades',
    );
    return res.items;
  }

  async createTrade(input: {
    template_id: string;
    title: string;
    declared_weight_g: string;
    declared_fineness: number;
  }): Promise<Trade> {
    const res = await this.request<{ trade: Trade }>('POST', this.prefix + '/trades', input);
    return res.trade;
  }

  async confirmTrade(id: string): Promise<Trade> {
    const res = await this.request<{ trade: Trade }>(
      'POST',
      this.prefix + '/trades/' + id + '/confirm',
      { confirmed_by_user_id: this.session.userId() },
    );
    return res.trade;
  }

  // ---- Deliveries ----
  async createDelivery(
    tradeId: string,
    input: { weight_g: string; fineness: number },
  ): Promise<Delivery> {
    const res = await this.request<{ delivery: Delivery; trade_status: string }>(
      'POST',
      this.prefix + '/trades/' + tradeId + '/deliveries',
      input,
    );
    return res.delivery;
  }

  async confirmDelivery(id: string): Promise<Delivery> {
    const res = await this.request<{ delivery: Delivery; trade_status: string }>(
      'POST',
      this.prefix + '/deliveries/' + id + '/confirm',
      { confirmed_by_user_id: this.session.userId() },
    );
    return res.delivery;
  }

  // ---- POS ----
  async listPosTransactions(): Promise<PosTransaction[]> {
    const res = await this.request<{ items: PosTransaction[]; total: number }>(
      'GET',
      this.prefix + '/pos/transactions',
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
      this.prefix + '/pos/transactions',
      {
        type: input.type,
        total_amount: input.total_amount,
        rate_snapshot: input.rate_snapshot,
        items: [],
      },
    );
    return res.transaction;
  }

  // ---- Repairs / custom orders ----
  async listRepairOrders(): Promise<RepairOrder[]> {
    const res = await this.request<{ items: RepairOrder[]; total: number }>(
      'GET',
      this.prefix + '/repair-orders',
    );
    return res.items;
  }

  async createRepairOrder(input: {
    kind: string;
    title: string;
    weight_g: string;
    fineness: number;
    estimated_cost: string;
    customer_id: string;
  }): Promise<RepairOrder> {
    const res = await this.request<{ order: RepairOrder }>(
      'POST',
      this.prefix + '/repair-orders',
      { description: '', ...input },
    );
    return res.order;
  }

  async transitionRepairOrder(id: string, to: string): Promise<RepairOrder> {
    const res = await this.request<{ order: RepairOrder }>(
      'POST',
      this.prefix + '/repair-orders/' + id + '/transition',
      { to },
    );
    return res.order;
  }

  // ---- Owner files (documents, generic) ----
  async listOwnerFiles(ownerType: string, ownerId: string): Promise<StoredFileMeta[]> {
    const params = new URLSearchParams();
    params.set('ownerType', ownerType);
    params.set('ownerId', ownerId);
    const res = await this.request<{ data: StoredFileMeta[]; total: number }>(
      'GET',
      '/documents/files?' + params.toString(),
    );
    return res.data;
  }

  async uploadOwnerFile(ownerType: string, ownerId: string, file: File, isPrivate: boolean): Promise<StoredFileMeta> {
    const contentBase64 = await readFileAsBase64(file);
    const res = await this.request<{ data: StoredFileMeta; deduplicated: boolean }>(
      'POST',
      '/documents/files',
      {
        ownerType: ownerType,
        ownerId: ownerId,
        fileName: file.name,
        mimeType: file.type,
        contentBase64: contentBase64,
        uploadedBy: this.session.userId(),
        isPrivate: isPrivate,
      },
    );
    return res.data;
  }

  ownerFileContentUrl(fileId: string): string {
    return this.baseUrl + '/documents/files/' + fileId + '/content';
  }

  async fetchPrivateFileObjectUrl(fileId: string): Promise<string> {
    const res = await fetch(this.baseUrl + '/documents/files/' + fileId + '/content', {
      headers: this.auth.authHeaders(),
    });
    if (res.ok === false) {
      throw new Error('HTTP ' + res.status);
    }
    return URL.createObjectURL(await res.blob());
  }
}

/** خواندن فایل به‌صورت base64 خالص (بدون پیشوند data-url) برای آپلود documents. */
function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خطا در خواندن فایل'));
    reader.onload = () => {
      const url = String(reader.result ?? '');
      const comma = url.indexOf(',');
      resolve(comma >= 0 ? url.slice(comma + 1) : url);
    };
    reader.readAsDataURL(file);
  });
}
