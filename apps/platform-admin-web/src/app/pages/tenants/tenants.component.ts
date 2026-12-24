import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, ToastService, TableComponent, TableCellDirective, InputComponent } from '@jip/design-system-angular';
import { PlatformApiService } from '../../core/platform-api.service';
import type { TenantRecordView } from '../../core/platform-api.service';

/** مدیریت مستاجران: همگام‌سازی، تعلیق و فعال‌سازی مجدد. */
@Component({
  selector: 'app-tenants',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent],
  template: `
  <section class="page">
    <jip-page-header title="مستاجران"></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <h3>کلید پلتفرم و سازمان</h3>
      <div class="form-row">
        <jip-input label="کلید پلتفرم" name="platformKey" [value]="platformKey()" (valueChange)="onKey($event)"></jip-input>
        <jip-input label="شناسه سازمان اپراتور" name="operatorOrg" [value]="operatorOrg()" (valueChange)="onOrg($event)"></jip-input>
        <jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>
      </div>
    </jip-card>
    <jip-card>
      <h3>ثبت/همگام‌سازی مستاجر</h3>
      <div class="form-row">
        <jip-input label="شناسه سازمان" name="syncOrg" [value]="syncOrg()" (valueChange)="syncOrg.set($event)"></jip-input>
        <jip-input label="نام" name="syncName" [value]="syncName()" (valueChange)="syncName.set($event)"></jip-input>
        <jip-input label="کد پلن" name="syncPlan" [value]="syncPlan()" (valueChange)="syncPlan.set($event)"></jip-input>
        <jip-button variant="primary" [disabled]="saving()" (clicked)="sync()">ثبت</jip-button>
      </div>
    </jip-card>
    <jip-card>
      <h3>فهرست ({{ total() }})</h3>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (tenants().length === 0) {
        <jip-empty-state title="مستاجری یافت نشد."></jip-empty-state>
      } @else {
        <jip-table [columns]="columns" [rows]="tenants()">
          <ng-template jipCell="plan" let-t><span class="mono">{{ t.planCode }}</span></ng-template>
          <ng-template jipCell="status" let-t>{{ tenantStatusFa(t.status) }}</ng-template>
          <ng-template jipCell="actions" let-t>
            <div class="form-row">
              <jip-button variant="secondary" (clicked)="askSuspend(t.organizationId)">تعلیق</jip-button>
              <jip-button variant="secondary" (clicked)="askReactivate(t.organizationId)">فعال‌سازی</jip-button>
            </div>
          </ng-template>
        </jip-table>
      }
    </jip-card>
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
  styles: `
    .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--space-4); }
  `,
  host: { dir: 'rtl' },
})
export class TenantsComponent implements OnInit {
  private readonly api = inject(PlatformApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [
    { key: 'name', label: 'نام' },
    { key: 'plan', label: 'پلن' },
    { key: 'status', label: 'وضعیت' },
    { key: 'actions', label: '' },
  ];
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
