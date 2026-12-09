import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

/** نمای قلم کاتالوگ — فقط فیلدهای عمومی، بدون قیمت خصوصی. */
export interface PublicCatalogVariant {
  attributeKey: string;
  attributeValue: string;
}

export interface PublicProductImage {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  contentUrl: string;
}

export interface PublicCatalogView {
  sku: string;
  skuId?: string;
  name: string;
  familyId?: string;
  familyName?: string;
  brandName?: string;
  categoryName?: string;
  weightG?: string;
  fineness?: number;
  variants?: PublicCatalogVariant[];
  imageUrl?: string;
}

export interface PublicCatalogResult {
  items: PublicCatalogView[];
  total: number;
}

export interface PublicCatalogQuery {
  q?: string;
  familyId?: string;
  limit?: number;
  offset?: number;
}

/**
 * کلاینت کاتالوگ عمومی مصرف‌کننده.
 * از GET /catalog/public بدون احراز هویت می‌خواند؛ پاسخ { items } است
 * و total در سمت کلاینت از طول items ساخته می‌شود.
 */
@Injectable({ providedIn: 'root' })
export class CatalogPublicApiService {
  private readonly baseUrl = environment.apiBaseUrl;

  async search(query: PublicCatalogQuery): Promise<PublicCatalogResult> {
    const params = new URLSearchParams();
    if (query.q !== undefined) {
      const q = query.q.trim();
      if (q.length > 0) {
        params.set('q', q);
      }
    }
    if (query.familyId !== undefined) {
      if (query.familyId.length > 0) {
        params.set('familyId', query.familyId);
      }
    }
    if (query.limit !== undefined) {
      params.set('limit', String(query.limit));
    }
    if (query.offset !== undefined) {
      params.set('offset', String(query.offset));
    }
    let url = this.baseUrl + '/catalog/public';
    const qs = params.toString();
    if (qs.length > 0) {
      url = url + '?' + qs;
    }
    const res = await fetch(url);
    if (res.ok === false) {
      throw new Error('HTTP ' + res.status);
    }
    const body = (await res.json()) as { items?: unknown[] };
    const raw = Array.isArray(body.items) ? body.items : [];
    const items: PublicCatalogView[] = raw.map((entry) => toCatalogView(entry));
    return { items: items, total: items.length };
  }

  /** فهرست تصاویر عمومی یک محصول (بدون احراز هویت). */
  async listPublicImages(skuId: string): Promise<PublicProductImage[]> {
    const res = await fetch(this.baseUrl + '/documents/public/catalog/' + skuId + '/files');
    if (res.ok === false) {
      throw new Error('HTTP ' + res.status);
    }
    const body = await res.json() as { data: PublicProductImage[] };
    return body.data;
  }

  /** نشانی مطلق بایت تصویر عمومی برای نمایش در img. */
  publicImageUrl(contentUrl: string): string {
    return this.baseUrl + contentUrl;
  }
}

/**
 * نگاشت projection بک‌اند ({family, design, sku, variants}) به نمای تخت
 * {sku, name, familyId} که جدول‌ها انتظار دارند. ورودی‌هایی که از قبل
 * تخت‌اند دست‌نخورده برمی‌گردند تا سازگاری دوسویه حفظ شود.
 */
function toCatalogView(entry: unknown): PublicCatalogView {
  if (entry !== null && typeof entry === 'object' && 'sku' in entry) {
    const e = entry as {
      sku?: { id?: unknown; skuCode?: unknown };
      design?: { id?: unknown; name?: unknown; defaultWeightG?: unknown; defaultFineness?: unknown };
      family?: { code?: unknown; name?: unknown };
      brand?: { name?: unknown };
      category?: { name?: unknown };
      variants?: unknown;
    };
    const sku = typeof e.sku?.skuCode === 'string' ? e.sku.skuCode : '';
    const skuId = typeof e.sku?.id === 'string' ? e.sku.id : undefined;
    const name =
      typeof e.design?.name === 'string' && e.design.name.length > 0 ? e.design.name : sku;
    const familyCode = typeof e.family?.code === 'string' ? e.family.code : undefined;
    const familyName = typeof e.family?.name === 'string' ? e.family.name : undefined;
    const brandName = typeof e.brand?.name === 'string' ? e.brand.name : undefined;
    const categoryName = typeof e.category?.name === 'string' ? e.category.name : undefined;
    const weightG = typeof e.design?.defaultWeightG === 'string' ? e.design.defaultWeightG : undefined;
    const fineness = typeof e.design?.defaultFineness === 'number' ? e.design.defaultFineness : undefined;
    const variants = Array.isArray(e.variants)
      ? (e.variants as Array<{ attributeKey?: unknown; attributeValue?: unknown }>)
        .filter((v) => typeof v.attributeKey === 'string' && typeof v.attributeValue === 'string')
        .map((v) => ({ attributeKey: v.attributeKey as string, attributeValue: v.attributeValue as string }))
      : undefined;
    const view: PublicCatalogView = { sku: sku, name: name };
    if (skuId !== undefined) {
      view.skuId = skuId;
    }
    if (familyCode !== undefined) {
      view.familyId = familyCode;
    }
    if (familyName !== undefined) {
      view.familyName = familyName;
    }
    if (brandName !== undefined) {
      view.brandName = brandName;
    }
    if (categoryName !== undefined) {
      view.categoryName = categoryName;
    }
    if (weightG !== undefined) {
      view.weightG = weightG;
    }
    if (fineness !== undefined) {
      view.fineness = fineness;
    }
    if (variants !== undefined) {
      view.variants = variants;
    }
    return view;
  }
  return entry as PublicCatalogView;
}
