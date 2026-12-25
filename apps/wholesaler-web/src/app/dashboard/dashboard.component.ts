import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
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
import { WholesalerApiService } from '../core/wholesaler-api.service';

const RFQ_STATUS_FA: Record<string, string> = { draft: 'پیش‌نویس', submitted: 'ثبت‌شده', cancelled: 'لغوشده', closed: 'بسته‌شده' };

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, StatCardComponent, PageHeaderComponent, SkeletonComponent, SpinnerComponent, TableComponent, TextComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  host: { dir: 'rtl' },
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly router = inject(Router);

  readonly rfqs = signal(0);
  readonly purchaseOrders = signal(0);
  readonly salesOrders = signal(0);
  readonly shipments = signal(0);
  readonly recentRfqs = signal<Array<{ code: string; status: string }>>([]);
  readonly recentColumns = [
    { key: 'code', label: 'کد' },
    { key: 'status', label: 'وضعیت' },
  ];
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const results = await Promise.all([
        this.api.listRfqs(),
        this.api.listPurchaseOrders(),
        this.api.listSalesOrders(),
        this.api.listShipments(),
      ]);
      this.rfqs.set(results[0].length);
      this.recentRfqs.set(
        results[0].slice(0, 5).map((r) => ({ code: r.code, status: RFQ_STATUS_FA[r.status] ?? r.status })),
      );
      this.purchaseOrders.set(results[1].length);
      this.salesOrders.set(results[2].length);
      this.shipments.set(results[3].length);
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
