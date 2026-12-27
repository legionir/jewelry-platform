import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { SessionService } from './session.service';
import { SubscriptionInactiveStore } from '@jip/subscription-banner';
import { AuthService } from './auth.service';

/**
 * Wholesaler API client — لایه ارتباط B2B اپ بنکدار با backend.
 * همه endpointها واقعی‌اند (procurement + sales، ثبت‌شده در routes/index.ts)
 * و با هدر x-organization-id سازمان جاری صدا زده می‌شوند.
 */

export interface RfqLine {
  skuId: string;
  quantity: string;
}

export interface Rfq {
  id: string;
  code: string;
  status: string;
  sourceOrganizationId: string;
  lines: RfqLine[];
  createdAt?: string;
  submittedAt?: string | null;
  closedAt?: string | null;
  cancelReason?: string | null;
  requestedDeliveryDate?: string | null;
  notes?: string | null;
}

export interface QuotationLine {
  lineId?: string;
  skuId: string;
  quantity: string;
  unitPriceRial: string;
  totalRial?: string;
}

export interface Quotation {
  id: string;
  code: string;
  status: string;
  rfqId: string;
  lines: QuotationLine[];
  totalRial?: string;
  validUntil?: string | null;
  terms?: string | null;
  createdAt?: string;
  issuedAt?: string | null;
  decidedAt?: string | null;
  decisionNote?: string | null;
}

export interface PurchaseOrderLine {
  id?: string;
  lineId?: string;
  skuId: string;
  quantity: string;
  unitPriceRial?: string;
  totalRial?: string;
}

export interface PurchaseOrderReceipt {
  receiptId: string;
  lineId: string;
  skuId?: string;
  quantity: string;
  unitPriceRial?: string;
  totalRial?: string;
  receivedAt?: string;
  notes?: string | null;
  sourceReceiptId?: string | null;
}

export interface PurchaseOrder {
  id: string;
  code: string;
  status: string;
  supplierOrganizationId: string;
  sourceQuotationId?: string | null;
  sourceRfqId?: string | null;
  lines: PurchaseOrderLine[];
  totalRial?: string;
  receivedQuantity?: string;
  returnedQuantity?: string;
  receipts?: PurchaseOrderReceipt[];
  expectedDeliveryDate?: string | null;
  notes?: string | null;
  createdAt?: string;
  submittedAt?: string | null;
  acceptedAt?: string | null;
  closedAt?: string | null;
  rejectReason?: string | null;
  cancelReason?: string | null;
}

export interface SalesOrderLine {
  lineId?: string;
  skuId: string;
  quantity: string;
  unitPriceRial?: string;
  totalRial?: string;
}

export interface SalesOrder {
  id: string;
  code?: string;
  status: string;
  sourcePurchaseOrderId?: string | null;
  buyerOrganizationId?: string | null;
  totalRial?: string;
  lines?: SalesOrderLine[];
  sourceQuotationId?: string | null;
  sourceRfqId?: string | null;
  expectedDeliveryDate?: string | null;
  notes?: string | null;
  createdAt?: string;
  submittedAt?: string | null;
  acceptedAt?: string | null;
  closedAt?: string | null;
  rejectReason?: string | null;
  cancelReason?: string | null;
}

export interface ShipmentLine {
  lineId: string;
  skuId: string;
  orderedQuantity: string;
  shippedQuantity: string;
  unitPriceRial: string;
  totalRial?: string;
}

export interface Shipment {
  id: string;
  code: string;
  status: string;
  salesOrderId: string;
  buyerOrganizationId?: string;
  sourcePurchaseOrderId?: string;
  lines?: ShipmentLine[];
  totalRial?: string;
  shippedQuantity?: string;
  returnedQuantity?: string;
  createdAt?: string;
  shippedAt?: string | null;
  closedAt?: string | null;
  disputeReason?: string | null;
  cancelReason?: string | null;
}

export interface ChangeRequest {
  id: string;
  status: string;
  purchaseOrderId: string;
  reason: string;
  createdAt?: string;
  decidedAt?: string | null;
  decisionNote?: string | null;
}

export interface StoredFileMeta {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  isPrivate: boolean;
  uploadedAt: string;
}

interface DataEnvelope<T> {
  data: T;
  total?: number;
}

@Injectable({ providedIn: 'root' })
export class WholesalerApiService {
  private readonly session = inject(SessionService);
  private readonly auth = inject(AuthService);
  private readonly subscriptionInactive = inject(SubscriptionInactiveStore);
  private readonly baseUrl = environment.apiBaseUrl;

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

  // ---- RFQ ----
  async listRfqs(): Promise<Rfq[]> {
    const res = await this.request<DataEnvelope<Rfq[]>>('GET', '/rfqs?limit=200');
    return res.data;
  }

  async createRfq(input: { code: string; sourceOrganizationId: string; lines: RfqLine[] }): Promise<Rfq> {
    const res = await this.request<DataEnvelope<Rfq>>('POST', '/rfqs', input);
    return res.data;
  }

  async submitRfq(id: string): Promise<Rfq> {
    const res = await this.request<DataEnvelope<Rfq>>('POST', '/rfqs/' + id + '/submit', {});
    return res.data;
  }

  async cancelRfq(id: string, reason: string): Promise<Rfq> {
    const res = await this.request<DataEnvelope<Rfq>>('POST', '/rfqs/' + id + '/cancel', { reason });
    return res.data;
  }

  // ---- Quotation ----
  async listQuotations(rfqId?: string): Promise<Quotation[]> {
    const q = rfqId === undefined ? '' : '?rfqId=' + encodeURIComponent(rfqId);
    const res = await this.request<DataEnvelope<Quotation[]>>('GET', '/quotations' + q);
    return res.data;
  }

  async issueQuotation(
    rfqId: string,
    input: { code: string; validUntil?: string | null; terms?: string | null; lines: QuotationLine[] },
  ): Promise<Quotation> {
    const res = await this.request<DataEnvelope<Quotation>>(
      'POST',
      '/rfqs/' + rfqId + '/quotations',
      input,
    );
    return res.data;
  }

  async acceptQuotation(id: string): Promise<Quotation> {
    const res = await this.request<DataEnvelope<Quotation>>(
      'POST',
      '/quotations/' + id + '/accept',
      {},
    );
    return res.data;
  }

  async rejectQuotation(id: string): Promise<Quotation> {
    const res = await this.request<DataEnvelope<Quotation>>(
      'POST',
      '/quotations/' + id + '/reject',
      {},
    );
    return res.data;
  }

  // ---- Purchase orders ----
  async listPurchaseOrders(): Promise<PurchaseOrder[]> {
    const res = await this.request<DataEnvelope<PurchaseOrder[]>>('GET', '/purchase-orders?limit=200');
    return res.data;
  }

  async getPurchaseOrder(id: string): Promise<PurchaseOrder> {
    const res = await this.request<DataEnvelope<PurchaseOrder>>('GET', '/purchase-orders/' + id);
    return res.data;
  }

  async createPurchaseOrder(input: {
    code: string;
    supplierOrganizationId: string;
    sourceQuotationId?: string | null;
    lines: QuotationLine[];
  }): Promise<PurchaseOrder> {
    const res = await this.request<DataEnvelope<PurchaseOrder>>('POST', '/purchase-orders', input);
    return res.data;
  }

  async submitPurchaseOrder(id: string): Promise<PurchaseOrder> {
    const res = await this.request<DataEnvelope<PurchaseOrder>>(
      'POST',
      '/purchase-orders/' + id + '/submit',
      {},
    );
    return res.data;
  }

  async transitionPurchaseOrder(id: string, to: string, reason?: string | null): Promise<PurchaseOrder> {
    const res = await this.request<DataEnvelope<PurchaseOrder>>(
      'POST',
      '/purchase-orders/' + id + '/status',
      { to, ...(reason !== undefined && reason !== null && reason.length > 0 ? { reason } : {}) },
    );
    return res.data;
  }

  async recordReceipt(
    id: string,
    input: { lineId: string; quantity: string; unitPriceRial: string },
  ): Promise<PurchaseOrder> {
    const res = await this.request<DataEnvelope<PurchaseOrder>>(
      'POST',
      '/purchase-orders/' + id + '/receipts',
      input,
    );
    return res.data;
  }

  async recordReturn(
    id: string,
    input: { receiptId: string; lineId: string; quantity: string; unitPriceRial: string },
  ): Promise<PurchaseOrder> {
    const res = await this.request<DataEnvelope<PurchaseOrder>>(
      'POST',
      '/purchase-orders/' + id + '/returns',
      input,
    );
    return res.data;
  }

  // ---- Change requests ----
  async listChangeRequests(): Promise<ChangeRequest[]> {
    const res = await this.request<DataEnvelope<ChangeRequest[]>>('GET', '/change-requests?limit=200');
    return res.data;
  }

  async decideChangeRequest(id: string, approve: boolean): Promise<unknown> {
    const res = await this.request<DataEnvelope<unknown>>(
      'POST',
      '/change-requests/' + id + '/decide',
      { approve },
    );
    return res.data;
  }

  // ---- Sales orders (mirror) + trade reference ----
  async listSalesOrders(): Promise<SalesOrder[]> {
    const res = await this.request<DataEnvelope<SalesOrder[]>>('GET', '/sales-orders?limit=200');
    return res.data;
  }

  async getSalesOrder(id: string): Promise<SalesOrder> {
    const res = await this.request<DataEnvelope<SalesOrder>>('GET', '/sales-orders/' + id);
    return res.data;
  }

  async transitionSalesOrder(id: string, to: string, reason?: string | null): Promise<SalesOrder> {
    const res = await this.request<DataEnvelope<SalesOrder>>(
      'POST',
      '/sales-orders/' + id + '/status',
      { to, ...(reason !== undefined && reason !== null && reason.length > 0 ? { reason } : {}) },
    );
    return res.data;
  }

  // ---- Shipments / delivery ----
  async listShipments(): Promise<Shipment[]> {
    const res = await this.request<DataEnvelope<Shipment[]>>('GET', '/sales/shipments?limit=200');
    return res.data;
  }

  async createShipment(input: {
    code: string;
    buyerOrganizationId: string;
    salesOrderId: string;
    sourcePurchaseOrderId: string;
    lines: Array<{
      lineId: string;
      skuId: string;
      orderedQuantity: string;
      shippedQuantity: string;
      unitPriceRial: string;
    }>;
  }): Promise<Shipment> {
    const res = await this.request<DataEnvelope<Shipment>>('POST', '/sales/shipments', input);
    return res.data;
  }

  async transitionShipment(id: string, to: string, reason?: string | null): Promise<Shipment> {
    const res = await this.request<DataEnvelope<Shipment>>(
      'POST',
      '/sales/shipments/' + id + '/transition',
      { to, ...(reason !== undefined && reason !== null && reason.length > 0 ? { reason } : {}) },
    );
    return res.data;
  }

  async createShipmentReturn(
    id: string,
    input: { code: string; lines: Array<{ lineId: string; quantity: string }>; reason: string },
  ): Promise<unknown> {
    const res = await this.request<DataEnvelope<unknown>>(
      'POST',
      '/sales/shipments/' + id + '/returns',
      input,
    );
    return res.data;
  }

  // ---- Owner files (documents, generic) ----
  async listOwnerFiles(ownerType: string, ownerId: string): Promise<StoredFileMeta[]> {
    const params = new URLSearchParams();
    params.set('ownerType', ownerType);
    params.set('ownerId', ownerId);
    const res = await this.request<DataEnvelope<StoredFileMeta[]>>(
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
        uploadedBy: this.session.actorId(),
        isPrivate: isPrivate,
      },
    );
    return res.data;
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
