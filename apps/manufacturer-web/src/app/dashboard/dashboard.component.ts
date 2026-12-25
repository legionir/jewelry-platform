import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  AlertComponent,
  ButtonComponent,
  CardComponent,
  StatCardComponent,
  PageHeaderComponent,
  SkeletonComponent,
  SpinnerComponent,
  TableComponent,
  TextComponent,
} from '@jip/design-system-angular';
import { ProductionApiService } from '../core/production-api.service';
import { PRODUCTION_ORDER_STATUS_LABEL } from '../pages/status-labels';

type RecentRow = {
  code: string;
  productId: string;
  quantity: string;
  status: string;
};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, StatCardComponent, PageHeaderComponent, SkeletonComponent, SpinnerComponent, TableComponent, TextComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  host: { dir: 'rtl' },
})
export class DashboardComponent {
  private readonly api = inject(ProductionApiService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly orderTotal = signal(0);
  readonly karigarTotal = signal(0);
  readonly workOrderTotal = signal(0);
  readonly openTicketTotal = signal(0);
  readonly recent = signal<RecentRow[]>([]);

  readonly columns = [
    { key: 'code', label: 'کد' },
    { key: 'productId', label: 'محصول' },
    { key: 'quantity', label: 'تعداد' },
    { key: 'status', label: 'وضعیت' },
  ];

  readonly hasRecent = computed(() => this.recent().length > 0);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [orders, karigars, workOrders, tickets, recent] = await Promise.all([
        this.api.listProductionOrders({ limit: 1 }),
        this.api.listKarigars({ active: true, limit: 1 }),
        this.api.listWorkOrders({ limit: 1 }),
        this.api.listJobTickets({ status: 'open', limit: 1 }),
        this.api.listProductionOrders({ limit: 5 }),
      ]);
      this.orderTotal.set(orders.total);
      this.karigarTotal.set(karigars.total);
      this.workOrderTotal.set(workOrders.total);
      this.openTicketTotal.set(tickets.total);
      this.recent.set(
        recent.items.map((o) => ({
          code: o.code,
          productId: o.productId,
          quantity: String(o.quantity),
          status: PRODUCTION_ORDER_STATUS_LABEL[o.status],
        })),
      );
    } catch {
      this.error.set('خطا در بارگذاری داشبورد؛ اتصال را بررسی کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  go(path: string): void {
    void this.router.navigate([path]);
  }
}
