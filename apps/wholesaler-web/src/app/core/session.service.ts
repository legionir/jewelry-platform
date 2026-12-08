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
    globalThis.localStorage?.getItem(this.ORG_KEY) ?? 'org-wholesaler',
  );
  readonly actorId = signal<string>(
    globalThis.localStorage?.getItem(this.ACTOR_KEY) ?? 'actor-wholesaler',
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
