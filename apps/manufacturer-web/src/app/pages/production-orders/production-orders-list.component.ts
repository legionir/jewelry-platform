import { Component, inject, signal, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatDateJalali } from '@jip/formatting';
import {
  PageHeaderComponent,
  TableComponent,
  TableCellDirective,
  AlertComponent,
  SelectComponent,
  CardComponent,
  FormRowComponent,
  LoadingStateComponent,
  ButtonComponent,
  BadgeComponent,
} from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { ProductionOrder } from '../../core/production-api.service';
import {
  PRODUCTION_ORDER_STATUS_LABEL,
  productionOrderStatusVariant,
  PRODUCTION_PRIORITY_LABEL,
  productionPriorityVariant,
} from '../status-labels';
import { PermissionService, ProductionPermissions } from '../../core/permission.guard';

@Component({
  selector: 'app-production-orders-list',
  standalone: true,
  imports: [
    PageHeaderComponent,
    RouterLink,
    TableComponent,
    TableCellDirective,
    AlertComponent,
    SelectComponent,
    CardComponent,
    FormRowComponent,
    LoadingStateComponent,
    ButtonComponent,
    BadgeComponent,
  ],
  templateUrl: './production-orders-list.component.html',
})
export class ProductionOrdersListComponent {
  private readonly api = inject(ProductionApiService);
  readonly ProductionPermissions = ProductionPermissions;
  readonly perms = inject(PermissionService);

  readonly orders = signal<ProductionOrder[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly statusFilter = signal('');
  readonly statusOptions = [
    { value: '', label: 'همه' },
    ...Object.entries(PRODUCTION_ORDER_STATUS_LABEL).map(([value, label]) => ({ value, label })),
  ];

  readonly columns = [
    { key: 'code', label: 'کد' },
    { key: 'productId', label: 'شناسه محصول' },
    { key: 'quantity', label: 'تعداد' },
    { key: 'status', label: 'وضعیت' },
    { key: 'priority', label: 'اولویت' },
    { key: 'requestedDate', label: 'تاریخ درخواست' },
    { key: 'details', label: 'جزئیات' },
  ];

  readonly rows = computed(() =>
    this.orders().map((o) => ({
      id: o.id,
      code: o.code,
      productId: o.productId,
      quantity: o.quantity,
      statusLabel: PRODUCTION_ORDER_STATUS_LABEL[o.status],
      statusVariant: productionOrderStatusVariant(o.status),
      priorityLabel: PRODUCTION_PRIORITY_LABEL[o.priority],
      priorityVariant: productionPriorityVariant(o.priority),
      requestedDate: formatDateJalali(o.requestedDate),
    })),
  );

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const status = (this.statusFilter() || undefined) as ProductionOrder['status'] | undefined;
      const page = await this.api.listProductionOrders(status === undefined ? {} : { status });
      this.orders.set(page.items);
    } catch {
      this.error.set('خطا در بارگذاری دستورهای تولید. لطفاً دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  onStatusChange(value: string): void {
    this.statusFilter.set(value);
    void this.load();
  }
}
