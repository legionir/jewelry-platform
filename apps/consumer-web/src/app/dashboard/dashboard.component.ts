import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  PageHeaderComponent,
  SkeletonComponent,
  LoadingStateComponent,
  StatCardComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import type { TableColumn } from '@jip/design-system-angular';
import { formatDateJalali, formatKarat, formatRial, formatWeight, toPersianDigits } from '@jip/formatting';
import { CatalogPublicApiService } from '../core/catalog-public-api.service';
import type { PublicCatalogView } from '../core/catalog-public-api.service';
import { DiscoveryApiService } from '../core/discovery-api.service';
import { ConsumerOrdersApiService } from '../core/consumer-orders-api.service';
import type { ConsumerOrder } from '../core/consumer-orders-api.service';

type StatusVariant = 'success' | 'warning' | 'danger' | 'info';

type OrderRow = {
  number: string;
  status: ConsumerOrder['status'];
  statusLabel: string;
  statusVariant: StatusVariant;
  totalLabel: string;
  createdAtLabel: string;
};

type ProductRow = {
  sku: string;
  name: string;
  specLabel: string;
};

const ORDER_STATUS: Record<ConsumerOrder['status'], { label: string; variant: StatusVariant }> = {
  pending_payment: { label: 'در انتظار پرداخت', variant: 'warning' },
  paid: { label: 'پرداخت‌شده', variant: 'success' },
  fulfilled: { label: 'تحویل‌شده', variant: 'success' },
  cancelled: { label: 'لغوشده', variant: 'danger' },
};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    RouterLink,
    SkeletonComponent,
    StatCardComponent,
    TableCellDirective,
    TableComponent,
  ],
  templateUrl: './dashboard.component.html',
  host: { dir: 'rtl' },
})
export class DashboardComponent {
  private readonly catalog = inject(CatalogPublicApiService);
  private readonly discovery = inject(DiscoveryApiService);
  private readonly ordersApi = inject(ConsumerOrdersApiService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly productTotal = signal(0);
  readonly favoriteTotal = signal(0);
  readonly orders = signal<ConsumerOrder[]>([]);
  readonly recentOrders = signal<OrderRow[]>([]);
  readonly suggestions = signal<ProductRow[]>([]);

  readonly skeletons = [1, 2, 3];
  readonly orderColumns: TableColumn[] = [
    { key: 'number', label: 'شماره سفارش' },
    { key: 'status', label: 'وضعیت' },
    { key: 'total', label: 'مبلغ' },
    { key: 'date', label: 'تاریخ ثبت' },
  ];

  readonly activeCount = computed(() =>
    this.orders().filter((o) => o.status === 'pending_payment' || o.status === 'paid').length,
  );
  readonly pendingNote = computed(() => {
    const pending = this.orders().filter((o) => o.status === 'pending_payment').length;
    return toPersianDigits(String(pending)) + ' مورد در حال پردازش';
  });

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [orders, favorites, products] = await Promise.all([
        this.ordersApi.list(),
        this.discovery.listFavorites(),
        this.catalog.search({ limit: 6, offset: 0 }),
      ]);
      this.orders.set(orders);
      this.favoriteTotal.set(favorites.length);
      this.productTotal.set(products.total);
      this.recentOrders.set(orders.slice(0, 5).map((o) => this.orderRow(o)));
      this.suggestions.set(products.items.slice(0, 3).map((p) => this.productRow(p)));
    } catch {
      this.error.set('خطا در دریافت اطلاعات. لطفاً دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  go(path: string): void {
    void this.router.navigate([path]);
  }

  digits(value: number): string {
    return toPersianDigits(String(value));
  }

  private orderRow(order: ConsumerOrder): OrderRow {
    const meta = ORDER_STATUS[order.status];
    return {
      number: order.number,
      status: order.status,
      statusLabel: meta.label,
      statusVariant: meta.variant,
      totalLabel: formatRial(order.totalRial),
      createdAtLabel: formatDateJalali(order.createdAt),
    };
  }

  private productRow(item: PublicCatalogView): ProductRow {
    const parts: string[] = [];
    if (item.weightG !== undefined) {
      const weight = Number(item.weightG);
      if (Number.isFinite(weight)) {
        try {
          parts.push(formatWeight(weight));
        } catch {
          parts.push(item.weightG + ' گرم');
        }
      }
    }
    if (item.fineness !== undefined) {
      try {
        parts.push(formatKarat(item.fineness));
      } catch {
        parts.push(String(item.fineness));
      }
    }
    return { sku: item.sku, name: item.name, specLabel: parts.join(' • ') };
  }
}
