import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { ConfirmDialogComponent, ToastService } from '@jip/design-system-angular';
import { PlatformApiService } from '../../core/platform-api.service';
import type { TenantRecordView } from '../../core/platform-api.service';

/** مدیریت مستاجران: همگام‌سازی، تعلیق و فعال‌سازی مجدد. */
@Component({
  selector: 'app-tenants',
  standalone: true,
  imports: [ConfirmDialogComponent],
  template: `
  <section class="page">
    <h2>مستاجران</h2>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <h3>کلید پلتفرم و سازمان</h3>
      <div class="form-row">
        <label>کلید پلتفرم<input [value]="platformKey()" (input)="onKey($any($event.target).value)" /></label>
        <label>شناسه سازمان اپراتور<input [value]="operatorOrg()" (input)="onOrg($any($event.target).value)" /></label>
        <button type="button" class="btn-outline" (click)="refresh()">به‌روزرسانی</button>
      </div>
    </div>
    <div class="card">
      <h3>ثبت/همگام‌سازی مستاجر</h3>
      <div class="form-row">
        <label>شناسه سازمان<input [value]="syncOrg()" (input)="syncOrg.set($any($event.target).value)" /></label>
        <label>نام<input [value]="syncName()" (input)="syncName.set($any($event.target).value)" /></label>
        <label>کد پلن<input [value]="syncPlan()" (input)="syncPlan.set($any($event.target).value)" /></label>
        <button type="button" class="btn-primary" [disabled]="saving()" (click)="sync()">ثبت</button>
      </div>
    </div>
    <div class="card">
      <h3>فهرست ({{ total() }})</h3>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (tenants().length === 0) {
        <p class="muted">مستاجری یافت نشد.</p>
      } @else {
        <table class="tbl">
          <thead><tr><th>نام</th><th>پلن</th><th>وضعیت</th><th></th></tr></thead>
          <tbody>
            @for (t of tenants(); track t.organizationId) {
              <tr>
                <td>{{ t.name }}</td>
                <td class="mono">{{ t.planCode }}</td>
                <td>{{ tenantStatusFa(t.status) }}</td>
                <td>
                  <div class="form-row">
                    <button type="button" class="btn-outline" (click)="askSuspend(t.organizationId)">تعلیق</button>
                    <button type="button" class="btn-outline" (click)="askReactivate(t.organizationId)">فعال‌سازی</button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </div>
    <jip-confirm-dialog
      [open]="pendingAction() !== null"
      [title]="pendingAction()?.kind === 'suspend' ? 'تعلیق مستاجر' : 'فعال‌سازی مستاجر'"
      [message]="pendingMessage()"
      confirmText="تأیید"
      cancelText="انصراف"
      [danger]="pendingAction()?.kind === 'suspend'"
      [loading]="confirmBusy()"
      (confirm)="doPending()"
      (cancel)="pendingAction.set(null)"
    ></jip-confirm-dialog>
  </section>
  `,
  styles: [
    '.page { display: grid; gap: 0.75rem; padding: 0.5rem 0; }',
    '.muted { color: #777; }',
    '.card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; }',
    '.form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; }',
    'label { display: grid; gap: 0.2rem; font-size: 0.85rem; }',
    'input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; }',
    '.btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; }',
    '.btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; }',
    '.tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; }',
    '.tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; }',
    '.mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; }',
    '.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }',
  ],
  host: { dir: 'rtl' },
})
export class TenantsComponent implements OnInit {
  private readonly api = inject(PlatformApiService);
  private readonly toast = inject(ToastService);

  readonly tenants = signal<TenantRecordView[]>([]);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingAction = signal<{ kind: 'suspend' | 'reactivate'; id: string } | null>(null);
  readonly syncOrg = signal('');
  readonly syncName = signal('');
  readonly syncPlan = signal('');

  tenantStatusFa(status: string): string {
    const label: Record<string, string> = { active: 'فعال', suspended: 'معلق' };
    return label[status] ?? status;
  }

  platformKey(): string {
    return this.api.platformKey();
  }

  operatorOrg(): string {
    return this.api.organizationId() ?? '';
  }

  onKey(value: string): void {
    this.api.setPlatformKey(value);
  }

  onOrg(value: string): void {
    this.api.setOrganizationId(value);
  }

  pendingMessage(): string {
    const action = this.pendingAction();
    if (action === null) {
      return '';
    }
    const shortId = '#' + action.id.slice(0, 8);
    return action.kind === 'suspend'
      ? 'مستاجر ' + shortId + ' تعلیق شود؟ دسترسی سازمان تا فعال‌سازی مجدد قطع می‌شود.'
      : 'مستاجر ' + shortId + ' دوباره فعال شود؟';
  }

  askSuspend(id: string): void {
    this.error.set(null);
    this.pendingAction.set({ kind: 'suspend', id });
  }

  askReactivate(id: string): void {
    this.error.set(null);
    this.pendingAction.set({ kind: 'reactivate', id });
  }

  async doPending(): Promise<void> {
    const action = this.pendingAction();
    if (action === null || this.confirmBusy()) {
      return;
    }
    this.confirmBusy.set(true);
    this.error.set(null);
    try {
      if (action.kind === 'suspend') {
        await this.api.suspendTenant(action.id, 'تعلیق از پنل مدیریت');
        this.toast.success('مستاجر تعلیق شد.');
      } else {
        await this.api.reactivateTenant(action.id);
        this.toast.success('مستاجر فعال شد.');
      }
      this.pendingAction.set(null);
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای عملیات');
    } finally {
      this.confirmBusy.set(false);
    }
  }

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const result = await this.api.listTenants(undefined, 200, 0);
      this.tenants.set(result.items);
      this.total.set(result.total);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async sync(): Promise<void> {
    if (this.syncOrg().trim().length === 0) {
      this.error.set('شناسه سازمان الزامی است.');
      return;
    }
    if (this.syncName().trim().length < 2) {
      this.error.set('نام مستاجر باید حداقل ۲ نویسه باشد.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      const plan = this.syncPlan().trim();
      await this.api.syncTenant({
        organizationId: this.syncOrg().trim(),
        name: this.syncName().trim(),
        ...(plan.length === 0 ? {} : { planCode: plan }),
      });
      this.toast.success('مستاجر ثبت شد.');
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای ثبت مستاجر');
    } finally {
      this.saving.set(false);
    }
  }
}
