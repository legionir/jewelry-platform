/**
 * Identity context — ارائه‌دهنده پیامک.
 *
 * در محیط dev/test از FakeSmsProvider استفاده می‌شود که کد را در حافظه نگه
 * می‌دارد و در کنسول لاگ می‌کند تا بدون سرویس واقعی پیامک بتوان جریان را تست کرد.
 * در production یک پیاده‌سازی واقعی (کاوه‌نگار و ...) جایگزین می‌شود.
 */

import type { SmsProvider } from '../application/ports.js';

/** پیاده‌سازی ساختگی برای dev/test: کد در حافظه + لاگ کنسول. */
export class FakeSmsProvider implements SmsProvider {
  /** آخرین کد ارسالی برای هر شماره (فقط برای تست). */
  private readonly sent = new Map<string, string[]>();

  async sendOtp(phone: string, code: string): Promise<void> {
    const list = this.sent.get(phone) ?? [];
    list.push(code);
    this.sent.set(phone, list);

    // در production این لاگ وجود نخواهد داشت؛ اینجا برای dev/test است.
    // eslint-disable-next-line no-console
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

/** ساخت provider بر اساس محیط (فعلاً همیشه fake). */
export function createSmsProvider(): SmsProvider {
  // در فازهای بعدی بر اساس env یک provider واقعی انتخاب می‌شود.
  return new FakeSmsProvider();
}
