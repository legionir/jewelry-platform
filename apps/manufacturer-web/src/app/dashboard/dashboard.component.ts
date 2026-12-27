import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { Router } from '@angular/router';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  PageHeaderComponent,
  SkeletonComponent,
  StatCardComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { toPersianDigits } from '@jip/formatting';
import { ProductionApiService } from '../core/production-api.service';
import type { JobTicket, KarigarProfile, ProductionOrder, WorkOrder } from '../core/production-api.service';
import { WORK_ORDER_STATUS_LABEL, workOrderStatusVariant } from '../pages/status-labels';

type StatusVariant = 'success' | 'warning' | 'danger' | 'info';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    PageHeaderComponent,
    SkeletonComponent,
    StatCardComponent,
    TableCellDirective,
    TableComponent,
  ],
  templateUrl: './dashboard.component.html',
  host: { dir: 'rtl' },
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(ProductionApiService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly skeletons = [1, 2, 3, 4];

  readonly orders = signal<ProductionOrder[]>([]);
  readonly karigars = signal<KarigarProfile[]>([]);
  readonly workOrders = signal<WorkOrder[]>([]);
  readonly tickets = signal<JobTicket[]>([]);

  readonly openOrders = computed(
    () => this.orders().filter((o) => o.status !== 'completed' && o.status !== 'closed' && o.status !== 'cancelled').length,
  );
  readonly activeWorkOrders = computed(
    () => this.workOrders().filter((w) => w.status === 'released' || w.status === 'in_progress').length,
  );
  readonly openTickets = computed(() => this.tickets().filter((t) => t.status === 'open').length);
  readonly activeKarigars = computed(() => this.karigars().length);

  readonly recentColumns: TableColumn[] = [
    { key: 'code', label: 'کد' },
    { key: 'productionOrderId', label: 'دستور تولید' },
    { key: 'progress', label: 'پیشرفت' },
    { key: 'status', label: 'وضعیت' },
  ];

  readonly recentWorkOrders = computed(() =>
    this.workOrders()
      .slice(0, 3)
      .map((w) => {
        const done = w.operations.filter((o) => o.status === 'completed').length;
        return {
          id: w.id,
          code: w.code,
          productionOrderId: w.productionOrderId,
          progress: `${this.digits(done)} از ${this.digits(w.operations.length)}`,
          statusLabel: WORK_ORDER_STATUS_LABEL[w.status],
          statusVariant: workOrderStatusVariant(w.status) as StatusVariant,
        };
      }),
  );

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [orders, karigars, workOrders, tickets] = await Promise.all([
        this.api.listProductionOrders(),
        this.api.listKarigars({ active: true }),
        this.api.listWorkOrders(),
        this.api.listJobTickets({ status: 'open' }),
      ]);
      this.orders.set(orders.items);
      this.karigars.set(karigars.items);
      this.workOrders.set(workOrders.items);
      this.tickets.set(tickets.items);
    } catch {
      this.error.set('خطا در بارگذاری داشبورد؛ اتصال را بررسی کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  digits(value: number): string {
    return toPersianDigits(String(value));
  }

  go(path: string): void {
    void this.router.navigate([path]);
  }
}
