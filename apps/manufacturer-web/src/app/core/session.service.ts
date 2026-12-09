import { Injectable, inject, signal } from '@angular/core';

/**
 * SessionService — نگه‌داری نشست سازمان/اجراکنندهٔ جاری.
 *
 * این نسخه از نسخهٔ مرجع (memberships) استفاده نمی‌کند؛ orgId/actorId
 * از localStorage خوانده می‌شوند تا درخواست‌های HTTP به هدرهای
 * x-organization-id / x-actor-id نگاشت شوند.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly ORG_KEY = 'jip.orgId';
  private readonly ACTOR_KEY = 'jip.actorId';

  readonly organizationId = signal<string>(localStorage.getItem(this.ORG_KEY) ?? '11111111-1111-4111-8111-111111111111');
  readonly actorId = signal<string>(localStorage.getItem(this.ACTOR_KEY) ?? '77777777-7777-4777-8777-777777777777');

  setOrganization(id: string): void {
    this.organizationId.set(id);
    localStorage.setItem(this.ORG_KEY, id);
  }

  setActor(id: string): void {
    this.actorId.set(id);
    localStorage.setItem(this.ACTOR_KEY, id);
  }
}
