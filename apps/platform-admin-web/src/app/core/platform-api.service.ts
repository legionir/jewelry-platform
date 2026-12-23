import { Injectable, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

/** نمای رکورد مستاجر در سطح پلتفرم. */
export interface TenantRecordView {
  organizationId: string;
  name: string;
  planCode: string;
  status: string;
  suspendReason: string | null;
}

/** نمای تیکت پشتیبانی. */
export interface SupportTicketView {
  id: string;
  organizationId: string;
  subject: string;
  message: string;
  priority: string;
  status: string;
  assignee: string | null;
  resolution: string | null;
  createdAt: string;
  updatedAt: string;
}

/** نمای وضعیت ارائه‌دهنده. */
export interface ProviderRecordView {
  kind: string;
  status: string;
  latencyMs: number | null;
  message: string | null;
  mode: string;
}

/** نمای ردپای حسابرسی مدیریتی. */
export interface AdminAuditView {
  id: string;
  at: string;
  actorOrg: string;
  action: string;
  target: string | null;
  detail: string | null;
}

function readStored(key: string, fallback: string): string {
  try {
    const value = globalThis.localStorage?.getItem(key);
    if (value !== null) {
      if (value !== undefined) {
        if (value.length >= 1) {
          return value;
        }
      }
    }
  } catch {
    // localStorage در دسترس نیست
  }
  return fallback;
}

/**
 * کلید پلتفرم: مقدار ذخیره‌شده کاربر، در نبود آن کلید محیط dev.
 * (در production کلید از env واقعی می‌آید و این fallback وجود ندارد.)
 */
function readStoredPlatformKey(): string {
  try {
    const value = globalThis.localStorage?.getItem('jip.platformKey');
    if (typeof value === 'string' && value.length > 0) {
      return value;
    }
  } catch {
    // localStorage در دسترس نیست
  }
  return environment.platformKey;
}

function writeStored(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // localStorage در دسترس نیست
  }
}

/**
 * Platform API client — tenant/support/provider/outbox/audit.
 * همه درخواست‌های مدیریتی هدرهای x-organization-id و x-platform-key را
 * از همین سرویس می‌گیرند (مقادیر در localStorage ماندگارند).
 */
@Injectable({ providedIn: 'root' })
export class PlatformApiService {
  private readonly baseUrl = environment.apiBaseUrl;
  private readonly auth = inject(AuthService);
  readonly platformKey = signal<string>(readStoredPlatformKey());
  readonly organizationId = this.auth.organizationId;

  setPlatformKey(key: string): void {
    const trimmed = key.trim();
    if (trimmed.length === 0) {
      return;
    }
    this.platformKey.set(trimmed);
    writeStored('jip.platformKey', trimmed);
  }

  setOrganizationId(id: string): void {
    const trimmed = id.trim();
    if (trimmed.length === 0) {
      return;
    }
    // منبع حقیقت AuthService است تا هدر x-organization-id در همه سرویس‌ها یکی باشد.
    this.auth.setOrganization(trimmed);
  }

  private headers(): Record<string, string> {
    const headers = this.auth.authHeaders();
    const key = this.platformKey();
    if (key.length > 0) {
      headers['x-platform-key'] = key;
    }
    return headers;
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(this.baseUrl + path, {
      method: method,
      headers: this.headers(),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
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

  async syncTenant(input: { organizationId: string; name: string; planCode?: string }): Promise<TenantRecordView> {
    const body: Record<string, unknown> = { organizationId: input.organizationId, name: input.name };
    if (input.planCode !== undefined) {
      body['planCode'] = input.planCode;
    }
    const res = await this.request<{ data: TenantRecordView }>('POST', '/admin/tenants/sync', body);
    return res.data;
  }

  async listTenants(status?: string, limit?: number, offset?: number): Promise<{ items: TenantRecordView[]; total: number }> {
    const params = new URLSearchParams();
    if (status !== undefined) {
      if (status.length > 0) {
        params.set('status', status);
      }
    }
    if (limit !== undefined) {
      params.set('limit', String(limit));
    }
    if (offset !== undefined) {
      params.set('offset', String(offset));
    }
    let path = '/admin/tenants';
    const qs = params.toString();
    if (qs.length > 0) {
      path = path + '?' + qs;
    }
    const res = await this.request<{ data: TenantRecordView[]; total: number }>('GET', path);
    return { items: res.data, total: res.total };
  }

  async getTenant(id: string): Promise<TenantRecordView> {
    const res = await this.request<{ data: TenantRecordView }>('GET', '/admin/tenants/' + encodeURIComponent(id));
    return res.data;
  }

  async suspendTenant(id: string, reason: string): Promise<TenantRecordView> {
    const path = '/admin/tenants/' + encodeURIComponent(id) + '/suspend';
    const res = await this.request<{ data: TenantRecordView }>('POST', path, { reason: reason });
    return res.data;
  }

  async reactivateTenant(id: string): Promise<TenantRecordView> {
    const path = '/admin/tenants/' + encodeURIComponent(id) + '/reactivate';
    const res = await this.request<{ data: TenantRecordView }>('POST', path, {});
    return res.data;
  }

  async openTicket(input: { subject: string; message: string; priority?: string }): Promise<SupportTicketView> {
    const body: Record<string, unknown> = { subject: input.subject, message: input.message };
    if (input.priority !== undefined) {
      body['priority'] = input.priority;
    }
    const res = await this.request<{ data: SupportTicketView }>('POST', '/admin/support/tickets', body);
    return res.data;
  }

  async listTickets(): Promise<SupportTicketView[]> {
    const res = await this.request<{ data: SupportTicketView[]; total: number }>('GET', '/admin/support/tickets');
    return res.data;
  }

  async noteTicket(id: string, message: string): Promise<SupportTicketView> {
    const path = '/admin/support/tickets/' + encodeURIComponent(id) + '/notes';
    const res = await this.request<{ data: SupportTicketView }>('POST', path, { message: message });
    return res.data;
  }

  async resolveTicket(id: string, resolution: string): Promise<SupportTicketView> {
    const path = '/admin/support/tickets/' + encodeURIComponent(id) + '/resolve';
    const res = await this.request<{ data: SupportTicketView }>('POST', path, { resolution: resolution });
    return res.data;
  }

  async listProviders(): Promise<ProviderRecordView[]> {
    const res = await this.request<{ data: ProviderRecordView[] }>('GET', '/admin/providers');
    return res.data;
  }

  async setProviderStatus(kind: string, status: string, message?: string): Promise<ProviderRecordView> {
    const body: Record<string, unknown> = { status: status };
    if (message !== undefined) {
      body['message'] = message;
    }
    const path = '/admin/providers/' + encodeURIComponent(kind) + '/status';
    const res = await this.request<{ data: ProviderRecordView }>('POST', path, body);
    return res.data;
  }

  async checkProvider(kind: string): Promise<ProviderRecordView> {
    const path = '/admin/providers/' + encodeURIComponent(kind) + '/check';
    const res = await this.request<{ data: ProviderRecordView }>('POST', path, {});
    return res.data;
  }

  async replayOutbox(ids: string[]): Promise<unknown> {
    const res = await this.request<{ data: unknown }>('POST', '/admin/outbox/replay', { ids: ids });
    return res.data;
  }

  async listAudit(input?: { actorOrg?: string; action?: string; limit?: number }): Promise<AdminAuditView[]> {
    const params = new URLSearchParams();
    if (input !== undefined) {
      if (input.actorOrg !== undefined) {
        if (input.actorOrg.length > 0) {
          params.set('actorOrg', input.actorOrg);
        }
      }
      if (input.action !== undefined) {
        if (input.action.length > 0) {
          params.set('action', input.action);
        }
      }
      if (input.limit !== undefined) {
        params.set('limit', String(input.limit));
      }
    }
    let path = '/admin/audit';
    const qs = params.toString();
    if (qs.length > 0) {
      path = path + '?' + qs;
    }
    const res = await this.request<{ data: AdminAuditView[]; total: number }>('GET', path);
    return res.data;
  }
}