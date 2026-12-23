import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { SessionService } from './session.service';
import { SubscriptionInactiveStore } from '@jip/subscription-banner';
import { AuthService } from './auth.service';

// --- Production domain types (mirror of API context) ---

export type ProductionOrderStatus = 'draft' | 'released' | 'in_progress' | 'completed' | 'closed' | 'cancelled';
export type ProductionPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface ProductionOrder {
  id: string;
  organizationId: string;
  code: string;
  productId: string;
  quantity: string;
  status: ProductionOrderStatus;
  requestedDate: Date;
  promisedDate: Date | null;
  priority: ProductionPriority;
  notes: string | null;
  bomVersionId: string | null;
  routingVersionId: string | null;
  releasedAt: Date | null;
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateProductionOrderInput {
  code: string;
  productId: string;
  quantity: string;
  requestedDate: string;
  promisedDate?: string | null;
  priority?: ProductionPriority;
  notes?: string | null;
}

export type OperationType =
  | 'casting'
  | 'sawing'
  | 'filing'
  | 'soldering'
  | 'setting'
  | 'polishing'
  | 'plating'
  | 'assembly'
  | 'quality_check'
  | 'packaging';

export type KarigarType = 'karigar' | 'contractor';
export type RateUnit = 'g' | 'piece' | 'hour';

export interface KarigarRate {
  operationType: OperationType;
  amount: string;
  unit: RateUnit;
  effectiveFrom: Date;
  validTo: Date | null;
}

export interface KarigarProfile {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  type: KarigarType;
  phone: string | null;
  skills: readonly OperationType[];
  rates: readonly KarigarRate[];
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateKarigarInput {
  code: string;
  name: string;
  type: KarigarType;
  phone?: string | null;
  skills?: OperationType[];
}

export type WorkOrderStatus = 'draft' | 'released' | 'in_progress' | 'completed' | 'cancelled';
export type OperationStatus = 'pending' | 'in_progress' | 'completed';

export interface WorkOrderOperation {
  sequence: number;
  operationType: OperationType;
  workCenterId: string;
  standardMinutes: string;
  setupMinutes: string;
  status: OperationStatus;
  assignedKarigarId: string | null;
  startedAt: Date | null;
  completedAt: Date | null;
}

export interface WorkOrder {
  id: string;
  organizationId: string;
  code: string;
  productionOrderId: string;
  status: WorkOrderStatus;
  operations: readonly WorkOrderOperation[];
  createdAt: Date;
  updatedAt: Date;
  cancelReason: string | null;
}

export type JobTicketStatus = 'open' | 'closed' | 'cancelled';

export interface JobTicketMaterialLine {
  lineId: string;
  materialId: string;
  description: string | null;
  issuedQuantity: string;
  returnedQuantity: string;
  issuedAt: Date;
  returnedAt: Date | null;
}

export interface JobTicket {
  id: string;
  organizationId: string;
  code: string;
  workOrderId: string;
  productionOrderId: string;
  karigarId: string;
  status: JobTicketStatus;
  lines: readonly JobTicketMaterialLine[];
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
  closeReason: string | null;
  cancelReason: string | null;
}

export interface Page<T> {
  items: T[];
  total: number;
}

export interface StoredFileMeta {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  isPrivate: boolean;
  uploadedAt: string;
}

/**
 * Production API client — فقط لایه ارتباط با backend (با fetch، بدون وابستگی rxjs).
 * هدرهای x-organization-id / x-actor-id از SessionService می‌آیند.
 */
@Injectable({ providedIn: 'root' })
export class ProductionApiService {
  private readonly session = inject(SessionService);
  private readonly auth = inject(AuthService);
  private readonly subscriptionInactive = inject(SubscriptionInactiveStore);
  private readonly baseUrl = environment.apiBaseUrl;

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const init: RequestInit = { method, headers: this.auth.authHeaders() };
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await fetch(`${this.baseUrl}${path}`, init);
    if (!res.ok) {
      let detail = '';
      let code = '';
      try {
        const j = (await res.json()) as { message?: string; error?: { message?: string; code?: string } };
        detail = j.message ?? (j.error !== undefined && typeof j.error.message === 'string' ? j.error.message : '');
        code = j.error !== undefined && typeof j.error.code === 'string' ? j.error.code : '';
      } catch {
        /* ignore parse errors */
      }
      if (code === 'SUBSCRIPTION_INACTIVE') {
        this.subscriptionInactive.notifyInactive(detail === '' ? null : detail);
      }
      throw new Error(`HTTP ${res.status} ${detail}`.trim());
    }
    return (await res.json()) as T;
  }

  // --- Production Orders ---

  listProductionOrders(params?: { status?: ProductionOrderStatus; limit?: number; offset?: number }): Promise<Page<ProductionOrder>> {
    const query: string[] = [];
    if (params?.status) query.push(`status=${params.status}`);
    if (params?.limit !== undefined) query.push(`limit=${params.limit}`);
    if (params?.offset !== undefined) query.push(`offset=${params.offset}`);
    const qs = query.length > 0 ? `?${query.join('&')}` : '';
    return this.request<{ data: ProductionOrder[]; total: number }>('GET', `/production-orders${qs}`).then(
      (r) => ({ items: r.data, total: r.total }),
    );
  }

  getProductionOrder(id: string): Promise<ProductionOrder> {
    return this.request<{ data: ProductionOrder }>('GET', `/production-orders/${id}`).then((r) => r.data);
  }

  createProductionOrder(input: CreateProductionOrderInput): Promise<ProductionOrder> {
    return this.request<{ data: ProductionOrder }>('POST', '/production-orders', input).then((r) => r.data);
  }

  releaseProductionOrder(id: string): Promise<ProductionOrder> {
    return this.request<{ data: ProductionOrder }>('POST', `/production-orders/${id}/release`, {}).then((r) => r.data);
  }

  updateProductionOrderStatus(id: string, status: ProductionOrderStatus, reason?: string | null): Promise<ProductionOrder> {
    return this.request<{ data: ProductionOrder }>('PATCH', `/production-orders/${id}/status`, {
      status,
      reason: reason ?? null,
    }).then((r) => r.data);
  }

  // --- Karigars ---

  listKarigars(params?: { type?: KarigarType; skill?: OperationType; active?: boolean; limit?: number; offset?: number }): Promise<Page<KarigarProfile>> {
    const query: string[] = [];
    if (params?.type) query.push(`type=${params.type}`);
    if (params?.skill) query.push(`skill=${params.skill}`);
    if (params?.active !== undefined) query.push(`active=${params.active}`);
    if (params?.limit !== undefined) query.push(`limit=${params.limit}`);
    if (params?.offset !== undefined) query.push(`offset=${params.offset}`);
    const qs = query.length > 0 ? `?${query.join('&')}` : '';
    return this.request<{ data: Page<KarigarProfile> }>('GET', `/karigars${qs}`).then((r) => r.data);
  }

  getKarigar(id: string): Promise<KarigarProfile> {
    return this.request<{ data: KarigarProfile }>('GET', `/karigars/${id}`).then((r) => r.data);
  }

  createKarigar(input: CreateKarigarInput): Promise<KarigarProfile> {
    return this.request<{ data: KarigarProfile }>('POST', '/karigars', input).then((r) => r.data);
  }

  setKarigarRate(id: string, input: { operationType: OperationType; amount: string; unit: RateUnit; effectiveFrom: string; validTo?: string | null }): Promise<KarigarProfile> {
    return this.request<{ data: KarigarProfile }>('POST', `/karigars/${id}/rates`, input).then((r) => r.data);
  }

  // --- Work Orders ---

  createWorkOrder(productionOrderId: string, code: string): Promise<WorkOrder> {
    return this.request<{ data: WorkOrder }>('POST', `/production-orders/${productionOrderId}/work-orders`, { code }).then(
      (r) => r.data,
    );
  }

  listWorkOrders(params?: { status?: WorkOrderStatus; productionOrderId?: string; limit?: number; offset?: number }): Promise<Page<WorkOrder>> {
    const query: string[] = [];
    if (params?.status) query.push(`status=${params.status}`);
    if (params?.productionOrderId) query.push(`productionOrderId=${params.productionOrderId}`);
    if (params?.limit !== undefined) query.push(`limit=${params.limit}`);
    if (params?.offset !== undefined) query.push(`offset=${params.offset}`);
    const qs = query.length > 0 ? `?${query.join('&')}` : '';
    return this.request<{ data: Page<WorkOrder> }>('GET', `/work-orders${qs}`).then((r) => r.data);
  }

  getWorkOrder(id: string): Promise<WorkOrder> {
    return this.request<{ data: WorkOrder }>('GET', `/work-orders/${id}`).then((r) => r.data);
  }

  releaseWorkOrder(id: string): Promise<WorkOrder> {
    return this.request<{ data: WorkOrder }>('POST', `/work-orders/${id}/release`, {}).then((r) => r.data);
  }

  assignOperation(workOrderId: string, sequence: number, karigarId: string): Promise<WorkOrder> {
    return this.request<{ data: WorkOrder }>('POST', `/work-orders/${workOrderId}/operations/${sequence}/assign`, {
      karigarId,
    }).then((r) => r.data);
  }

  changeOperationStatus(workOrderId: string, sequence: number, to: 'in_progress' | 'completed'): Promise<WorkOrder> {
    return this.request<{ data: WorkOrder }>('POST', `/work-orders/${workOrderId}/operations/${sequence}/status`, {
      to,
    }).then((r) => r.data);
  }

  cancelWorkOrder(id: string, reason: string): Promise<WorkOrder> {
    return this.request<{ data: WorkOrder }>('POST', `/work-orders/${id}/cancel`, { reason }).then((r) => r.data);
  }

  // --- Job Tickets ---

  createJobTicket(workOrderId: string, code: string, karigarId: string): Promise<JobTicket> {
    return this.request<{ data: JobTicket }>('POST', `/work-orders/${workOrderId}/job-tickets`, {
      code,
      karigarId,
    }).then((r) => r.data);
  }

  listJobTickets(params?: { status?: JobTicketStatus; workOrderId?: string; karigarId?: string; limit?: number; offset?: number }): Promise<Page<JobTicket>> {
    const query: string[] = [];
    if (params?.status) query.push(`status=${params.status}`);
    if (params?.workOrderId) query.push(`workOrderId=${params.workOrderId}`);
    if (params?.karigarId) query.push(`karigarId=${params.karigarId}`);
    if (params?.limit !== undefined) query.push(`limit=${params.limit}`);
    if (params?.offset !== undefined) query.push(`offset=${params.offset}`);
    const qs = query.length > 0 ? `?${query.join('&')}` : '';
    return this.request<{ data: Page<JobTicket> }>('GET', `/job-tickets${qs}`).then((r) => r.data);
  }

  getJobTicket(id: string): Promise<JobTicket> {
    return this.request<{ data: JobTicket }>('GET', `/job-tickets/${id}`).then((r) => r.data);
  }

  issueMaterial(jobTicketId: string, input: { materialId: string; description?: string | null; quantity: string }): Promise<JobTicket> {
    return this.request<{ data: JobTicket }>('POST', `/job-tickets/${jobTicketId}/material-issue`, input).then(
      (r) => r.data,
    );
  }

  returnMaterial(jobTicketId: string, lineId: string, quantity: string): Promise<JobTicket> {
    return this.request<{ data: JobTicket }>('POST', `/job-tickets/${jobTicketId}/material-return`, {
      lineId,
      quantity,
    }).then((r) => r.data);
  }

  closeJobTicket(jobTicketId: string, reason?: string | null): Promise<JobTicket> {
    return this.request<{ data: JobTicket }>('POST', `/job-tickets/${jobTicketId}/close`, {
      reason: reason ?? null,
    }).then((r) => r.data);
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
