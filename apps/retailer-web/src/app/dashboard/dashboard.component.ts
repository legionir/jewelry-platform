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
import { RetailerApiService } from '../core/retailer-api.service';

const POS_TYPE_LABEL: Record<string, string> = {
  sale: 'فروش',
  return: 'مرجوعی',
  conversion: 'تبدیل',
};

type PosRow = {
  id: string;
  type: string;
  amount: string;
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
  private readonly api = inject(RetailerApiService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly posTotal = signal(0);
  readonly repairTotal = signal(0);
  readonly purchaseTotal = signal(0);
  readonly catalogTotal = signal(0);
  readonly recent = signal<PosRow[]>([]);

  readonly columns = [
    { key: 'type', label: 'نوع' },
    { key: 'amount', label: 'مبلغ (ریال)' },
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
      const [pos, repairs, purchases, catalog] = await Promise.all([
        this.api.listPosTransactions(),
        this.api.listRepairOrders(),
        this.api.listPurchaseOrders(),
        this.api.searchCatalog(''),
      ]);
      this.posTotal.set(pos.length);
      this.repairTotal.set(repairs.length);
      this.purchaseTotal.set(purchases.length);
      this.catalogTotal.set(catalog.length);
      this.recent.set(
        pos.slice(0, 5).map((t) => ({
          id: t.id,
          type: POS_TYPE_LABEL[t.type] ?? t.type,
          amount: t.totalAmount ?? '—',
          status: t.status ?? '—',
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
