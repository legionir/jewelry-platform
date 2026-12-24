/**
 * Identity context — ارائه‌دهنده پیامک.
 *
 * انتخاب بر اساس محیط:
 *   SMS_PROVIDER=fake            → FakeSmsProvider (کد در حافظه + لاگ کنسول؛ فقط dev/test)
 *   SMS_PROVIDER=smsir|kavenegar → HttpSmsProvider (POST به SMS_PROVIDER_BASE_URL)
 *
 * در production استفاده از fake ممنوع است و boot با خطای واضح متوقف می‌شود.
 */

import type { SmsProvider } from '../application/ports.js';
import { SmsProviderUnavailableError } from '../domain/errors.js';

/** پیاده‌سازی ساختگی برای dev/test: کد در حافظه + لاگ کنسول. */
export class FakeSmsProvider implements SmsProvider {
  /** آخرین کد ارسالی برای هر شماره (فقط برای تست). */
  private readonly sent = new Map<string, string[]>();

  async sendOtp(phone: string, code: string): Promise<void> {
    const list = this.sent.get(phone) ?? [];
    list.push(code);
    this.sent.set(phone, list);

    // در production این لاگ وجود نخواهد داشت؛ اینجا برای dev/test است.
     
    console.info(`[FakeSmsProvider] OTP for ${phone}: ${code}`);
  }

  /** آخرین کد ارسالی برای شماره (فقط تست). */
  lastCode(phone: string): string | undefined {
    const list = this.sent.get(phone);
    return list === undefined || list.length === 0 ? undefined : list[list.length - 1];
  }

  /** همه کدهای ارسالی برای شماره (فقط تست). */
  codes(phone: string): string[] {
    return [...(this.sent.get(phone) ?? [])];
  }

  /** پاک کردن حافظه (بین تست‌ها). */
  clear(): void {
    this.sent.clear();
  }
}

/** تنظیمات ارائه‌دهنده HTTP پیامک. */
export interface HttpSmsProviderOptions {
  readonly provider: string;
  readonly baseUrl: string;
  readonly apiKey?: string;
  readonly timeoutMs?: number;
}

/**
 * ارائه‌دهنده HTTP پیامک: POST /send با بدنه { phone, message }.
 * timeout با AbortController اعمال می‌شود؛ هر شکست به Error با پیام واضح نگاشت می‌شود.
 */
export class HttpSmsProvider implements SmsProvider {
  constructor(private readonly options: HttpSmsProviderOptions) {}

  async sendOtp(phone: string, code: string): Promise<void> {
    const controller = new AbortController();
    const timeoutMs = this.options.timeoutMs ?? 5000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (this.options.apiKey !== undefined && this.options.apiKey.length > 0) {
        headers['Authorization'] = 'Bearer ' + this.options.apiKey;
      }
      const res = await fetch(this.options.baseUrl.replace(/\/$/, '') + '/send', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          phone,
          message: `کد تأیید شما: ${code}`,
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new SmsProviderUnavailableError(
          this.options.provider,
          `HTTP ${res.status}`,
        );
      }
    } catch (error) {
      if (error instanceof SmsProviderUnavailableError) {
        throw error;
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw new SmsProviderUnavailableError(
          this.options.provider,
          `timeout after ${timeoutMs}ms`,
        );
      }
      throw new SmsProviderUnavailableError(
        this.options.provider,
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      clearTimeout(timer);
    }
  }
}

/** ورودی factory (زیرمجموعه‌ای از process.env). */
export interface SmsProviderEnv {
  readonly nodeEnv?: string | undefined;
  readonly smsProvider?: string | undefined;
  readonly smsBaseUrl?: string | undefined;
  readonly smsApiKey?: string | undefined;
  readonly smsTimeoutMs?: number | undefined;
}

/**
 * ساخت provider بر اساس محیط.
 * @throws در production اگر provider=fake باشد یا baseUrl خالی باشد.
 */
export function createSmsProvider(env: SmsProviderEnv = {}): SmsProvider {
  const provider = (env.smsProvider ?? 'fake').trim().toLowerCase();
  const isProduction = env.nodeEnv === 'production';

  if (provider === 'fake') {
    if (isProduction) {
      throw new Error(
        'SMS_PROVIDER=fake در محیط production مجاز نیست. یک ارائه‌دهنده واقعی (smsir|kavenegar) تنظیم کنید.',
      );
    }
    return new FakeSmsProvider();
  }

  if (provider === 'smsir' || provider === 'kavenegar') {
    const baseUrl = env.smsBaseUrl?.trim();
    if (baseUrl === undefined || baseUrl.length === 0) {
      throw new Error(`SMS_PROVIDER_BASE_URL برای ارائه‌دهنده ${provider} الزامی است.`);
    }
    return new HttpSmsProvider({
      provider,
      baseUrl,
      ...(env.smsApiKey !== undefined ? { apiKey: env.smsApiKey } : {}),
      ...(env.smsTimeoutMs !== undefined ? { timeoutMs: env.smsTimeoutMs } : {}),
    });
  }

  throw new Error(`SMS_PROVIDER ناشناخته است: ${provider} (مجاز: fake|smsir|kavenegar)`);
}
