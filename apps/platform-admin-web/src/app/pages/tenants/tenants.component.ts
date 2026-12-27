import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ConfirmDialogComponent,
  EmptyStateComponent,
  FormRowComponent,
  InputComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  TableCellDirective,
  TableComponent,
  ToastService,
} from '@jip/design-system-angular';
import { toPersianDigits } from '@jip/formatting';
import { PlatformApiService } from '../../core/platform-api.service';
import type { TenantRecordView } from '../../core/platform-api.service';
import { tenantStatus } from '../status-labels';

/** مدیریت مستاجران: همگام‌سازی، تعلیق و فعال‌سازی مجدد. */
@Component({
  selector: 'app-tenants',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    TableCellDirective,
    TableComponent,
  ],
  templateUrl: './tenants.component.html',
  host: { dir: 'rtl' },
})
export class TenantsComponent implements OnInit {
  private readonly api = inject(PlatformApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [
    { key: 'name', label: 'نام سازمان' },
    { key: 'orgId', label: 'شناسه سازمان' },
    { key: 'plan', label: 'پلن' },
    { key: 'status', label: 'وضعیت' },
    { key: 'actions', label: 'عملیات' },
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

  status(status: string) {
    return tenantStatus(status);
  }

  digits(value: number): string {
    return toPersianDigits(String(value));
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
