import { Injectable, signal } from '@angular/core';

/**
 * SessionService — نشست جاری اپ بنکدار (سازمان/اجراکننده).
 * orgId/actorId در localStorage نگه‌داری می‌شوند و به هدرهای
 * x-organization-id / x-actor-id درخواست‌ها نگاشت می‌شوند.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly ORG_KEY = 'jip.orgId';
  private readonly ACTOR_KEY = 'jip.actorId';

  readonly organizationId = signal<string>(
    globalThis.localStorage?.getItem(this.ORG_KEY) ?? '33333333-3333-4333-8333-333333333333',
  );
  readonly actorId = signal<string>(
    globalThis.localStorage?.getItem(this.ACTOR_KEY) ?? '77777777-7777-4777-8777-777777777777',
  );

  setOrganization(id: string): void {
    this.organizationId.set(id);
    globalThis.localStorage?.setItem(this.ORG_KEY, id);
  }

  setActor(id: string): void {
    this.actorId.set(id);
    globalThis.localStorage?.setItem(this.ACTOR_KEY, id);
  }
}
