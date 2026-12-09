import { Injectable, signal } from '@angular/core';

/**
 * SessionService — نشست جاری اپ کیفی (سازمان/کاربر).
 * orgId/userId در localStorage نگه‌داری می‌شوند و به هدرهای
 * x-organization-id / x-user-id درخواست‌ها نگاشت می‌شوند.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly ORG_KEY = 'jip.orgId';
  private readonly USER_KEY = 'jip.userId';

  readonly organizationId = signal<string>(
    globalThis.localStorage?.getItem(this.ORG_KEY) ?? '66666666-6666-4666-8666-666666666666',
  );
  readonly userId = signal<string>(
    globalThis.localStorage?.getItem(this.USER_KEY) ?? '77777777-7777-4777-8777-777777777777',
  );

  setOrganization(id: string): void {
    this.organizationId.set(id);
    globalThis.localStorage?.setItem(this.ORG_KEY, id);
  }

  setUser(id: string): void {
    this.userId.set(id);
    globalThis.localStorage?.setItem(this.USER_KEY, id);
  }
}
