import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { ConsumerSessionService } from './consumer-session.service';
import { AuthService } from './auth.service';

/** نمای عمومی فروشنده — فقط فیلدهای عمومی، بدون داده مالی/داخلی. */
export interface SellerProfileView {
  organizationId: string;
  displayName: string;
  city: string;
  bio: string;
  capabilities: string[];
  verified: boolean;
}

/** نمای استعلام مصرف‌کننده با وضعیت SLA. */
export interface InquiryView {
  id: string;
  sellerOrganizationId: string;
  consumerKey: string;
  listingRef: string | null;
  message: string;
  contact: string;
  status: string;
  createdAt: string;
  dueAt: string;
  answeredAt: string | null;
  answerMessage: string | null;
  closedAt: string | null;
}

/** نمای علاقه‌مندی مصرف‌کننده. */
export interface FavoriteView {
  id: string;
  kind: string;
  refId: string;
  createdAt: string;
}

export interface SellerSearchResult {
  items: SellerProfileView[];
  total: number;
}

/**
 * کلاینت discovery مصرف‌کننده: جست‌وجوی فروشنده، ثبت استعلام، صندوق
 * فروشنده (پاسخ/بستن)، و علاقه‌مندی‌ها. هدر x-consumer-key از نشست
 * مصرف‌کننده و هدر x-organization-id برای عملیات فروشنده خوانده می‌شود.
 */
@Injectable({ providedIn: 'root' })
export class DiscoveryApiService {
  private readonly session = inject(ConsumerSessionService);
  private readonly auth = inject(AuthService);
  private readonly baseUrl = environment.apiBaseUrl;

  private async request<T>(method: string, path: string, headers: Record<string, string>, body?: unknown): Promise<T> {
    const init: RequestInit = { method: method, headers: headers };
    if (body !== undefined) init.body = JSON.stringify(body);
    const res = await fetch(this.baseUrl + path, init);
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

  private publicHeaders(): Record<string, string> {
    return {};
  }

  private consumerHeaders(): Record<string, string> {
    return { ...this.auth.authHeaders(), 'x-consumer-key': this.session.consumerKey() };
  }

  private sellerHeaders(): Record<string, string> {
    return { ...this.auth.authHeaders(), 'x-organization-id': this.session.organizationId() };
  }

  async searchSellers(input: { q?: string; city?: string; capability?: string; verified?: boolean; limit?: number; offset?: number }): Promise<SellerSearchResult> {
    const params = new URLSearchParams();
    if (input.q !== undefined) {
      const q = input.q.trim();
      if (q.length > 0) {
        params.set('q', q);
      }
    }
    if (input.city !== undefined) {
      const city = input.city.trim();
      if (city.length > 0) {
        params.set('city', city);
      }
    }
    if (input.capability !== undefined) {
      const capability = input.capability.trim();
      if (capability.length > 0) {
        params.set('capability', capability);
      }
    }
    if (input.verified === true) {
      params.set('verified', 'true');
    }
    if (input.limit !== undefined) {
      params.set('limit', String(input.limit));
    }
    if (input.offset !== undefined) {
      params.set('offset', String(input.offset));
    }
    let path = '/discovery/sellers';
    const qs = params.toString();
    if (qs.length > 0) {
      path = path + '?' + qs;
    }
    const res = await this.request<{ data: SellerProfileView[]; total: number }>('GET', path, this.publicHeaders());
    return { items: res.data, total: res.total };
  }

  async getSeller(orgId: string): Promise<SellerProfileView> {
    const res = await this.request<{ data: SellerProfileView }>('GET', '/discovery/sellers/' + encodeURIComponent(orgId), this.publicHeaders());
    return res.data;
  }

  async createInquiry(input: { sellerOrganizationId: string; listingRef?: string; message: string; contact: string; consentGiven: boolean }): Promise<InquiryView> {
    const body: Record<string, unknown> = {
      sellerOrganizationId: input.sellerOrganizationId,
      message: input.message,
      contact: input.contact,
      consentGiven: input.consentGiven,
    };
    if (input.listingRef !== undefined) {
      const ref = input.listingRef.trim();
      if (ref.length > 0) {
        body['listingRef'] = ref;
      }
    }
    const res = await this.request<{ data: InquiryView }>('POST', '/discovery/inquiries', this.consumerHeaders(), body);
    return res.data;
  }

  async listSellerInquiries(overdueOnly: boolean): Promise<InquiryView[]> {
    const flag = overdueOnly ? 'true' : 'false';
    const res = await this.request<{ data: InquiryView[]; total: number }>('GET', '/discovery/inquiries?overdueOnly=' + flag, this.sellerHeaders());
    return res.data;
  }

  async answerInquiry(id: string, message: string): Promise<{ inquiry: InquiryView; withinSla: boolean }> {
    const res = await this.request<{ data: InquiryView; withinSla: boolean }>('POST', '/discovery/inquiries/' + encodeURIComponent(id) + '/answer', this.sellerHeaders(), { message: message });
    return { inquiry: res.data, withinSla: res.withinSla };
  }

  async closeInquiry(id: string): Promise<InquiryView> {
    const res = await this.request<{ data: InquiryView }>('POST', '/discovery/inquiries/' + encodeURIComponent(id) + '/close', this.sellerHeaders(), {});
    return res.data;
  }

  async listFavorites(): Promise<FavoriteView[]> {
    const res = await this.request<{ data: FavoriteView[]; total: number }>('GET', '/discovery/favorites', this.consumerHeaders());
    return res.data;
  }

  async addFavorite(kind: string, refId: string): Promise<FavoriteView> {
    const res = await this.request<{ data: FavoriteView }>('POST', '/discovery/favorites', this.consumerHeaders(), { kind: kind, refId: refId });
    return res.data;
  }

  async removeFavorite(kind: string, refId: string): Promise<void> {
    const path = '/discovery/favorites?kind=' + encodeURIComponent(kind) + '&refId=' + encodeURIComponent(refId);
    await this.request<{ data: { removed: boolean } }>('DELETE', path, this.consumerHeaders());
  }
}