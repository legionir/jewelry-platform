import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { SessionService } from './session.service';
import { SubscriptionInactiveStore } from '@jip/subscription-banner';
import { AuthService } from './auth.service';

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
  createdAt?: string;
}

export interface RepairOrder {
  id: string;
  kind: string;
  title: string;
  status: string;
  customer_id: string;
  customerId?: string;
  weight_g?: string;
  weightG?: string;
  fineness?: number;
  estimatedCost?: string;
  description?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PurchaseOrder {
  id: string;
  code: string;
  status: string;
  supplierOrganizationId: string;
  totalRial?: string;
  createdAt?: string;
  expectedDeliveryDate?: string | null;
  receivedQuantity?: string;
  lines: Array<{ lineId?: string; skuId: string; quantity: string; unitPriceRial?: string; totalRial?: string }>;
}

export interface PublicCatalogItem {
  sku: string;
  name: string;
  familyId?: string;
  familyName?: string;
  brandName?: string;
  categoryName?: string;
  weightG?: string;
}

/** موجودیت‌های مدیریتی کاتالوگ خصوصی (آینه پاسخ API). */
export interface CatalogBrand {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  createdAt: string;
}

export interface CatalogCategory {
  id: string;
  organizationId: string;
  brandId: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  createdAt: string;
}

export interface CatalogFamily {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  description: string;
  isActive: boolean;
  createdAt: string;
}

export interface CatalogDesign {
  id: string;
  organizationId: string;
  familyId: string;
  code: string;
  name: string;
  description: string;
  defaultFineness: number;
  defaultWeightG: string;
  isActive: boolean;
  createdAt: string;
}

export interface CatalogSku {
  id: string;
  organizationId: string;
  designId: string;
  categoryId: string;
  skuCode: string;
  barcode: string | null;
  description: string;
  isActive: boolean;
  createdAt: string;
}

export interface CatalogVariant {
  id: string;
  skuId: string;
  attributeKey: string;
  attributeValue: string;
  createdAt: string;
}

export interface PrivateCatalogVariant {
  attributeKey: string;
  attributeValue: string;
}

export interface PrivateCatalogItem {
  brand: { id: string; code: string; name: string };
  category: { id: string; code: string; name: string };
  family: CatalogFamily;
  design: CatalogDesign;
  /** زیرمجموعه SKU در نمای private (بدون description). */
  sku: CatalogSku;
  variants: PrivateCatalogVariant[];
}

export interface ProductCompliance {
  id: string;
  organizationId: string;
  skuId: string;
  manufacturerCode: string;
  standardMark: string | null;
  assayReference: string | null;
  certificateDocumentId: string | null;
  verifiedSource: string | null;
  verifiedAt: string | null;
  status: string;
}

export interface ProductListing {
  id: string;
  organizationId: string;
  skuId: string;
  visibility: string;
  publishedAt: string | null;
  unpublishedAt: string | null;
  publicDescription: string | null;
  displayPriceSnapshotId: string | null;
  consentGivenBy: string | null;
  consentGivenAt: string | null;
}

export interface StoredFileMeta {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  isPrivate: boolean;
  uploadedAt: string;
}

export interface PublicProductImage {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  contentUrl: string;
}

@Injectable({ providedIn: 'root' })
export class RetailerApiService {
  private readonly session = inject(SessionService);
  private readonly auth = inject(AuthService);
  private readonly subscriptionInactive = inject(SubscriptionInactiveStore);
  private readonly baseUrl = environment.apiBaseUrl;

  readonly backendAvailable = true;

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {
      ...this.auth.authHeaders(),
      'Content-Type': 'application/json',
    };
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

  // ---- Catalog management (private) ----
  async listBrands(): Promise<CatalogBrand[]> {
    const res = await this.request<{ items: CatalogBrand[] }>(
      'GET',
      '/catalog/brands?limit=200',
    );
    return res.items;
  }

  async createBrand(input: { code: string; name: string; description?: string }): Promise<CatalogBrand> {
    return this.request<CatalogBrand>('POST', '/catalog/brands', input);
  }

  async listCategories(brandId?: string): Promise<CatalogCategory[]> {
    const params = new URLSearchParams();
    params.set('limit', '200');
    if (brandId !== undefined && brandId.length > 0) {
      params.set('brandId', brandId);
    }
    const res = await this.request<{ items: CatalogCategory[] }>(
      'GET',
      '/catalog/categories?' + params.toString(),
    );
    return res.items;
  }

  async createCategory(input: { brandId: string; code: string; name: string; description?: string }): Promise<CatalogCategory> {
    return this.request<CatalogCategory>('POST', '/catalog/categories', input);
  }

  async listFamilies(): Promise<CatalogFamily[]> {
    const res = await this.request<{ items: CatalogFamily[] }>(
      'GET',
      '/catalog/families?limit=200',
    );
    return res.items;
  }

  async createFamily(input: { code: string; name: string; description?: string }): Promise<CatalogFamily> {
    return this.request<CatalogFamily>('POST', '/catalog/families', input);
  }

  async listDesigns(familyId?: string): Promise<CatalogDesign[]> {
    const params = new URLSearchParams();
    params.set('limit', '200');
    if (familyId !== undefined && familyId.length > 0) {
      params.set('familyId', familyId);
    }
    const res = await this.request<{ items: CatalogDesign[] }>(
      'GET',
      '/catalog/designs?' + params.toString(),
    );
    return res.items;
  }

  async createDesign(input: {
    familyId: string; code: string; name: string; description?: string;
    defaultFineness?: number; defaultWeightG?: string;
  }): Promise<CatalogDesign> {
    return this.request<CatalogDesign>('POST', '/catalog/designs', input);
  }

  async listSkus(designId?: string): Promise<CatalogSku[]> {
    const params = new URLSearchParams();
    params.set('limit', '200');
    if (designId !== undefined && designId.length > 0) {
      params.set('designId', designId);
    }
    const res = await this.request<{ items: CatalogSku[] }>(
      'GET',
      '/catalog/skus?' + params.toString(),
    );
    return res.items;
  }

  async createSku(input: {
    designId: string; categoryId: string; skuCode: string; barcode?: string; description?: string;
  }): Promise<CatalogSku> {
    return this.request<CatalogSku>('POST', '/catalog/skus', input);
  }

  async listVariants(skuId: string): Promise<CatalogVariant[]> {
    const res = await this.request<{ items: CatalogVariant[] }>(
      'GET',
      '/catalog/skus/' + skuId + '/variants?limit=200',
    );
    return res.items;
  }

  async addVariant(skuId: string, input: { attributeKey: string; attributeValue: string }): Promise<CatalogVariant> {
    return this.request<CatalogVariant>('POST', '/catalog/skus/' + skuId + '/variants', input);
  }

  async getPrivateCatalog(): Promise<PrivateCatalogItem[]> {
    const res = await this.request<{ items: PrivateCatalogItem[] }>(
      'GET',
      '/catalog/private',
    );
    return res.items;
  }

  async getCompliance(skuId: string): Promise<ProductCompliance | null> {
    const res = await this.request<{ data: ProductCompliance | null }>(
      'GET',
      '/catalog/skus/' + skuId + '/compliance',
    );
    return res.data;
  }

  async upsertCompliance(skuId: string, input: {
    manufacturerCode: string; standardMark?: string | null;
    assayReference?: string | null; certificateDocumentId?: string | null;
  }): Promise<ProductCompliance> {
    const res = await this.request<{ data: ProductCompliance }>(
      'PUT',
      '/catalog/skus/' + skuId + '/compliance',
      input,
    );
    return res.data;
  }

  async listListings(): Promise<ProductListing[]> {
    const res = await this.request<{ data: ProductListing[]; total: number }>(
      'GET',
      '/catalog/listings',
    );
    return res.data;
  }

  async createListing(skuId: string, publicDescription?: string): Promise<ProductListing> {
    const res = await this.request<{ data: ProductListing }>(
      'POST',
      '/catalog/listings',
      { skuId: skuId, publicDescription: publicDescription ?? null },
    );
    return res.data;
  }

  async publishListing(id: string, visibility: string, consentGivenBy: string): Promise<ProductListing> {
    const res = await this.request<{ data: ProductListing }>(
      'POST',
      '/catalog/listings/' + id + '/publish',
      { visibility: visibility, consentGivenBy: consentGivenBy },
    );
    return res.data;
  }

  async unpublishListing(id: string): Promise<ProductListing> {
    const res = await this.request<{ data: ProductListing }>(
      'POST',
      '/catalog/listings/' + id + '/unpublish',
      {},
    );
    return res.data;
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

  // ---- Product files (documents) ----
  async listProductFiles(skuId: string): Promise<StoredFileMeta[]> {
    return this.listOwnerFiles('catalog', skuId);
  }

  productFileContentUrl(fileId: string): string {
    return this.baseUrl + '/documents/files/' + fileId + '/content';
  }

  async uploadProductFile(skuId: string, file: File, isPrivate: boolean): Promise<StoredFileMeta> {
    return this.uploadOwnerFile('catalog', skuId, file, isPrivate);
  }

  async listPublicProductImages(skuId: string): Promise<PublicProductImage[]> {
    const res = await fetch(this.baseUrl + '/documents/public/catalog/' + skuId + '/files');
    if (res.ok === false) {
      throw new Error('HTTP ' + res.status);
    }
    const body = await res.json() as { data: PublicProductImage[] };
    return body.data;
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

  publicImageUrl(contentUrl: string): string {
    return this.baseUrl + contentUrl;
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

/**
 * نگاشت projection بک‌اند ({family, design, sku, variants}) به نمای تخت
 * {sku, name, familyId} که جدول ویترین انتظار دارد.
 */
function toCatalogView(entry: unknown): PublicCatalogItem {
  if (entry !== null && typeof entry === 'object' && 'sku' in entry) {
    const e = entry as {
      sku?: { skuCode?: unknown };
      design?: { name?: unknown; defaultWeightG?: unknown };
      family?: { code?: unknown; name?: unknown };
      brand?: { name?: unknown };
      category?: { name?: unknown };
    };
    const sku = typeof e.sku?.skuCode === 'string' ? e.sku.skuCode : '';
    const name =
      typeof e.design?.name === 'string' && e.design.name.length > 0 ? e.design.name : sku;
    const familyId = typeof e.family?.code === 'string' ? e.family.code : undefined;
    const familyName = typeof e.family?.name === 'string' ? e.family.name : undefined;
    const brandName = typeof e.brand?.name === 'string' ? e.brand.name : undefined;
    const categoryName = typeof e.category?.name === 'string' ? e.category.name : undefined;
    const weightRaw = e.design?.defaultWeightG;
    const weightG =
      typeof weightRaw === 'string' && weightRaw.length > 0
        ? weightRaw
        : typeof weightRaw === 'number'
          ? String(weightRaw)
          : undefined;
    const item: PublicCatalogItem = { sku: sku, name: name };
    if (familyId !== undefined) item.familyId = familyId;
    if (familyName !== undefined) item.familyName = familyName;
    if (brandName !== undefined) item.brandName = brandName;
    if (categoryName !== undefined) item.categoryName = categoryName;
    if (weightG !== undefined) item.weightG = weightG;
    return item;
  }
  return entry as PublicCatalogItem;
}
