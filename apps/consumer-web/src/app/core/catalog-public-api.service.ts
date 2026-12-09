import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

/** نمای قلم کاتالوگ — فقط فیلدهای عمومی، بدون قیمت خصوصی. */
export interface PublicCatalogView {
  sku: string;
  name: string;
  familyId?: string;
  familyName?: string;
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
}

/**
 * نگاشت projection بک‌اند ({family, design, sku, variants}) به نمای تخت
 * {sku, name, familyId} که جدول‌ها انتظار دارند. ورودی‌هایی که از قبل
 * تخت‌اند دست‌نخورده برمی‌گردند تا سازگاری دوسویه حفظ شود.
 */
function toCatalogView(entry: unknown): PublicCatalogView {
  if (entry !== null && typeof entry === 'object' && 'sku' in entry) {
    const e = entry as {
      sku?: { skuCode?: unknown };
      design?: { name?: unknown };
      family?: { code?: unknown; name?: unknown };
    };
    const sku = typeof e.sku?.skuCode === 'string' ? e.sku.skuCode : '';
    const name =
      typeof e.design?.name === 'string' && e.design.name.length > 0 ? e.design.name : sku;
    const familyCode = typeof e.family?.code === 'string' ? e.family.code : undefined;
    const familyName = typeof e.family?.name === 'string' ? e.family.name : undefined;
    if (familyCode === undefined) {
      return { sku: sku, name: name, familyName: familyName };
    }
    return { sku: sku, name: name, familyId: familyCode, familyName: familyName };
  }
  return entry as PublicCatalogView;
}
