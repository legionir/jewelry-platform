import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { formatDateJalali } from '@jip/formatting';
import { PageHeaderComponent, TableComponent, TableCellDirective, AlertComponent, SelectComponent, CardComponent, FormRowComponent, LoadingStateComponent } from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { WorkOrder } from '../../core/production-api.service';
import { WORK_ORDER_STATUS_LABEL, workOrderStatusVariant } from '../status-labels';

@Component({
  selector: 'app-work-orders-list',
  standalone: true,
  imports: [PageHeaderComponent, CommonModule, RouterLink, TableComponent, TableCellDirective, AlertComponent, SelectComponent, CardComponent, FormRowComponent, LoadingStateComponent],
  templateUrl: './work-orders-list.component.html',
})
export class WorkOrdersListComponent {
  private readonly api = inject(ProductionApiService);

  readonly orders = signal<WorkOrder[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly statusFilter = signal('');
  readonly statusOptions = [
    { value: '', label: 'همه وضعیت‌ها' },
    ...Object.entries(WORK_ORDER_STATUS_LABEL).map(([value, label]) => ({ value, label })),
  ];

  readonly columns = [
    { key: 'code', label: 'کد' },
    { key: 'productionOrderId', label: 'دستور تولید' },
    { key: 'status', label: 'وضعیت' },
    { key: 'progress', label: 'پیشرفت' },
    { key: 'createdAt', label: 'تاریخ ایجاد' },
    { key: 'details', label: 'جزئیات' },
  ];

  readonly rows = computed(() =>
    this.orders().map((w) => {
      const done = w.operations.filter((o) => o.status === 'completed').length;
      return {
        id: w.id,
        code: w.code,
        productionOrderId: w.productionOrderId,
        status: WORK_ORDER_STATUS_LABEL[w.status],
        progress: `${done} / ${w.operations.length}`,
        createdAt: formatDateJalali(w.createdAt),
      };
    }),
  );

  statusLabel(status: string): string {
    return WORK_ORDER_STATUS_LABEL[status as keyof typeof WORK_ORDER_STATUS_LABEL] ?? status;
  }

  statusVariant(status: string): string {
    return workOrderStatusVariant(status as WorkOrder['status']);
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const status = (this.statusFilter() || undefined) as WorkOrder['status'] | undefined;
      const page = await this.api.listWorkOrders(status === undefined ? {} : { status });
      this.orders.set(page.items);
    } catch {
      this.error.set('خطا در بارگذاری دستورهای کار');
    } finally {
      this.loading.set(false);
    }
  }

  onStatusChange(value: string): void {
    this.statusFilter.set(value);
    void this.load();
  }
}
