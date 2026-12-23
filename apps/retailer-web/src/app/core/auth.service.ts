import { Injectable, computed, signal } from '@angular/core';
import { environment } from '../../environments/environment';

/**
 * AuthService — ورود با OTP و نگه‌داری توکن‌ها.
 *
 * جریان:
 *   1) requestOtp(phone) → POST /auth/otp/request
 *   2) verifyOtp(phone, code) → POST /auth/otp/verify → accessToken/refreshToken
 *   3) memberships() → GET /me/memberships → انتخاب سازمان فعال
 *
 * توکن‌ها در localStorage نگه داشته می‌شوند و در هدر Authorization هر
 * درخواست فرستاده می‌شوند. هیچ شناسه سازمان/کاربر هاردکدی وجود ندارد.
 */

const ACCESS_KEY = 'jip.accessToken';
const REFRESH_KEY = 'jip.refreshToken';
const ORG_KEY = 'jip.orgId';
const ROLE_KEY = 'jip.role';

export interface MembershipSummary {
  organizationId: string;
  role: string;
  status: string;
}

export interface VerifyOtpResult {
  userId: string;
  isNewUser: boolean;
  accessToken: string;
  refreshToken: string;
}

/** خواندن payload توکن (بدون اعتبارسنجی امضا؛ فقط برای نمایش شناسه کاربر). */
function decodeJwtPayload(token: string): { sub?: string; phone?: string } | null {
  try {
    const part = token.split('.')[1];
    if (part === undefined) return null;
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json) as { sub?: string; phone?: string };
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly baseUrl = environment.apiBaseUrl;

  readonly accessToken = signal<string | null>(readStored(ACCESS_KEY));
  readonly refreshToken = signal<string | null>(readStored(REFRESH_KEY));
  readonly organizationId = signal<string | null>(readStored(ORG_KEY));
  /** نقش کاربر در سازمان انتخاب‌شده (از /me/memberships). */
  readonly role = signal<string | null>(readStored(ROLE_KEY));

  readonly isAuthenticated = computed(() => {
    const token = this.accessToken();
    return token !== null && token.length > 0;
  });

  readonly userId = computed(() => {
    const token = this.accessToken();
    if (token === null) return null;
    return decodeJwtPayload(token)?.sub ?? null;
  });

  readonly phone = computed(() => {
    const token = this.accessToken();
    if (token === null) return null;
    return decodeJwtPayload(token)?.phone ?? null;
  });

  /**
   * درخواست کد یک‌بارمصرف. در محیط dev سرور کد را در پاسخ برمی‌گرداند
   * (devCode) تا بدون سرویس پیامک واقعی بتوان وارد شد؛ در production
   * این فیلد وجود ندارد و null برمی‌گردد.
   */
  async requestOtp(phone: string): Promise<string | null> {
    const res = await fetch(this.baseUrl + '/auth/otp/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
    });
    if (!res.ok) {
      throw new Error(await errorMessage(res));
    }
    const body = (await res.json()) as { devCode?: string };
    return typeof body.devCode === 'string' ? body.devCode : null;
  }

  async verifyOtp(phone: string, code: string): Promise<VerifyOtpResult> {
    const res = await fetch(this.baseUrl + '/auth/otp/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, code }),
    });
    if (!res.ok) {
      throw new Error(await errorMessage(res));
    }
    const result = (await res.json()) as VerifyOtpResult;
    this.setTokens(result.accessToken, result.refreshToken);
    // سازمان فعال: اولین عضویت فعال کاربر.
    const memberships = await this.memberships();
    if (memberships.length > 0) {
      this.setOrganization(memberships[0].organizationId);
      this.setRole(memberships[0].role);
    }
    return result;
  }

  async memberships(): Promise<MembershipSummary[]> {
    const res = await fetch(this.baseUrl + '/me/memberships', {
      headers: this.authHeaders(),
    });
    if (!res.ok) {
      return [];
    }
    const body = (await res.json()) as { data: MembershipSummary[] };
    return body.data;
  }

  async refresh(): Promise<boolean> {
    const token = this.refreshToken();
    if (token === null) return false;
    const res = await fetch(this.baseUrl + '/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: token }),
    });
    if (!res.ok) {
      this.clear();
      return false;
    }
    const body = (await res.json()) as { accessToken: string; refreshToken: string };
    this.setTokens(body.accessToken, body.refreshToken);
    return true;
  }

  async logout(): Promise<void> {
    const token = this.refreshToken();
    if (token !== null) {
      await fetch(this.baseUrl + '/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: token }),
      }).catch(() => undefined);
    }
    this.clear();
  }

  /** هدرهای احراز هویت برای درخواست‌های API. */
  authHeaders(): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = this.accessToken();
    if (token !== null) {
      headers['Authorization'] = 'Bearer ' + token;
    }
    const org = this.organizationId();
    if (org !== null) {
      headers['x-organization-id'] = org;
    }
    return headers;
  }

  setTokens(accessToken: string, refreshToken: string): void {
    this.accessToken.set(accessToken);
    this.refreshToken.set(refreshToken);
    writeStored(ACCESS_KEY, accessToken);
    writeStored(REFRESH_KEY, refreshToken);
  }

  setOrganization(id: string): void {
    this.organizationId.set(id);
    writeStored(ORG_KEY, id);
  }

  setRole(role: string): void {
    this.role.set(role);
    writeStored(ROLE_KEY, role);
  }

  clear(): void {
    this.accessToken.set(null);
    this.refreshToken.set(null);
    this.organizationId.set(null);
    this.role.set(null);
    removeStored(ACCESS_KEY);
    removeStored(REFRESH_KEY);
    removeStored(ORG_KEY);
    removeStored(ROLE_KEY);
  }
}

function readStored(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    /* localStorage در دسترس نیست */
  }
}

function removeStored(key: string): void {
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
    /* localStorage در دسترس نیست */
  }
}

async function errorMessage(res: Response): Promise<string> {
  try {
    const parsed = (await res.json()) as { message?: string; error?: { message?: string } };
    if (typeof parsed.error?.message === 'string') return parsed.error.message;
    if (typeof parsed.message === 'string') return parsed.message;
  } catch {
    /* بدنه JSON نیست */
  }
  return 'HTTP ' + res.status;
}
