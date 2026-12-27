import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { Router } from '@angular/router';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  PageHeaderComponent,
  SkeletonComponent,
  StatCardComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { formatRial, toPersianDigits } from '@jip/formatting';
import { WholesalerApiService } from '../core/wholesaler-api.service';
import type { PurchaseOrder } from '../core/wholesaler-api.service';
import {
  PURCHASE_ORDER_STATUS_LABEL,
  purchaseOrderStatusVariant,
} from '../pages/status-labels';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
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
  private readonly api = inject(WholesalerApiService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly skeletons = [1, 2, 3, 4];

  readonly openRfqs = signal(0);
  readonly pendingQuotations = signal(0);
  readonly openPurchaseOrders = signal(0);
  readonly shipmentsInTransit = signal(0);
  readonly recentOrders = signal<PurchaseOrder[]>([]);

  readonly recentColumns: TableColumn[] = [
    { key: 'code', label: 'کد' },
    { key: 'supplier', label: 'تأمین‌کننده' },
    { key: 'amountLabel', label: 'مبلغ' },
    { key: 'status', label: 'وضعیت' },
  ];

  readonly recentRows = computed(() =>
    this.recentOrders().map((o) => ({
      id: o.id,
      code: o.code,
      supplier: o.supplierOrganizationId,
      amountLabel: this.orderAmountLabel(o),
      statusLabel: PURCHASE_ORDER_STATUS_LABEL[o.status] ?? o.status,
      statusVariant: purchaseOrderStatusVariant(o.status),
    })),
  );

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [rfqs, quotations, purchaseOrders, shipments] = await Promise.all([
        this.api.listRfqs(),
        this.api.listQuotations(),
        this.api.listPurchaseOrders(),
        this.api.listShipments(),
      ]);
      this.openRfqs.set(
        rfqs.filter((r) => r.status === 'draft' || r.status === 'submitted').length,
      );
      this.pendingQuotations.set(quotations.filter((q) => q.status === 'issued').length);
      this.openPurchaseOrders.set(
        purchaseOrders.filter((o) =>
          ['draft', 'submitted', 'accepted', 'in_progress'].includes(o.status),
        ).length,
      );
      this.shipmentsInTransit.set(
        shipments.filter((s) => ['shipped', 'in_transit', 'partially_delivered'].includes(s.status)).length,
      );
      this.recentOrders.set(purchaseOrders.slice(0, 3));
    } catch {
      this.error.set('خطا در دریافت اطلاعات داشبورد. لطفاً دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  orderAmountLabel(order: PurchaseOrder): string {
    if (order.totalRial !== undefined && order.totalRial.length > 0) {
      return this.money(order.totalRial);
    }
    if (order.lines.length === 0) return '—';
    let total = 0;
    for (const line of order.lines) {
      const qty = Number(line.quantity);
      const unit = Number(line.unitPriceRial ?? 0);
      if (!Number.isFinite(qty) || !Number.isFinite(unit)) return '—';
      total += qty * unit;
    }
    return this.money(total);
  }

  money(raw: string | number): string {
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(n)) return typeof raw === 'string' && raw.length > 0 ? raw : '—';
    try {
      return formatRial(n);
    } catch {
      return toPersianDigits(String(raw));
    }
  }

  digits(value: number): string {
    return toPersianDigits(String(value));
  }

  go(path: string): void {
    void this.router.navigate([path]);
  }
}
