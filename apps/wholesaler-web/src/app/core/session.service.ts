import { Injectable, computed, inject } from '@angular/core';
import { AuthService } from './auth.service';

/**
 * SessionService — نمای سازگاری نشست سازمان/کاربر جاری.
 * منبع حقیقت AuthService است؛ هیچ UUID پیش‌فرض دمویی وجود ندارد.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly auth = inject(AuthService);

  readonly organizationId = computed(() => this.auth.organizationId() ?? '');
  readonly actorId = computed(() => this.auth.userId() ?? '');

  setOrganization(id: string): void {
    this.auth.setOrganization(id);
  }
}
