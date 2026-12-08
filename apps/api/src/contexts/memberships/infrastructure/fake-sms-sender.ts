/**
 * Memberships context — فرستنده ساختگی پیامک دعوت (dev/test).
 *
 * توکن خام فقط در حافظه نگه داشته می‌شود تا تست‌ها بتوانند جریان accept را
 * بدون سرویس واقعی پیامک اجرا کنند. در production با adapter واقعی
 * (کاوه‌نگار و ...) جایگزین می‌شود؛ الگو مشابه FakeSmsProvider در identity.
 */

import type { InvitationSmsSender } from '../application/ports.js';

/** پیاده‌سازی in-memory برای dev/test. */
export class FakeInvitationSmsSender implements InvitationSmsSender {
  private readonly sent: { phone: string; token: string; organizationId: string }[] = [];

  async sendInvitation(phone: string, token: string, organizationId: string): Promise<void> {
    this.sent.push({ phone, token, organizationId });
  }

  /** همه ارسال‌ها (فقط تست). */
  allSent(): { phone: string; token: string; organizationId: string }[] {
    return [...this.sent];
  }

  /** آخرین توکن ارسالی برای شماره (فقط تست). */
  lastTokenFor(phone: string): string | null {
    for (let i = this.sent.length - 1; i >= 0; i--) {
      if (this.sent[i] !== undefined && this.sent[i].phone === phone) {
        const entry = this.sent[i] as { token: string };
        return entry.token;
      }
    }
    return null;
  }
}
