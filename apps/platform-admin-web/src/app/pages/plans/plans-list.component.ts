import { Component, inject, signal } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective } from '@jip/design-system-angular';
import type { OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { BillingApiService } from '../../core/billing-api.service';
import type { Plan } from '../../core/billing-api.service';

/** فهرست پلن‌های اشتراک + ساخت پلن جدید. */
@Component({
  selector: 'app-plans-list',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective],
  template: `
  <section class="page"><jip-page-header title="پلن‌ها"></jip-page-header><jip-card><div class="form-row"><jip-button variant="primary" (clicked)='goNew()'>پلن جدید</jip-button><jip-button variant="secondary" (clicked)='refresh()'>به‌روزرسانی</jip-button></div></jip-card>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}<jip-card>@if (loading()) {<div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>} @else if (plans().length === 0) {
        <jip-empty-state title="پلنی ثبت نشده است."></jip-empty-state>} @else {<jip-table [columns]="columns" [rows]="plans()">
  <ng-template jipCell="code" let-p><span class="mono">{{ p.code }}</span></ng-template>
  <ng-template jipCell="cycle" let-p>{{ p.billingCycle === 'monthly' ? 'ماهانه' : 'سالانه' }}</ng-template>
  <ng-template jipCell="status" let-p>{{ p.isActive ? 'فعال' : 'غیرفعال' }}</ng-template>
  <ng-template jipCell="actions" let-p><jip-button variant="secondary" (clicked)="goEdit(p.id)">مشاهده</jip-button></ng-template>
</jip-table>}</jip-card></section>
  `,
  host: { dir: 'rtl' },
})
export class PlansListComponent implements OnInit {
  private readonly api = inject(BillingApiService);
  private readonly router = inject(Router);

  readonly columns: TableColumn[] = [
    { key: 'code', label: 'کد' },
    { key: 'name', label: 'نام' },
    { key: 'price', label: 'قیمت (ریال)' },
    { key: 'cycle', label: 'دوره' },
    { key: 'status', label: 'وضعیت' },
    { key: 'actions', label: '' },
  ];
  readonly plans = signal<Plan[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.refresh();
  }

  goNew(): void {
    void this.router.navigate(['/plans/new']);
  }

  goEdit(id: string): void {
    void this.router.navigate(['/plans', id, 'edit']);
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.plans.set(await this.api.listPlans());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }
}