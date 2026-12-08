import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WholesalerApiService } from '../core/wholesaler-api.service';

/**
 * داشبورد بنکدار: شمارش زنده RFQها، سفارش‌های خرید/فروش و محموله‌ها
 * از backend واقعی + میانبر ناوبری.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink],
  template: `
  <section class="page">
    <h2>داشبورد پخش عمده</h2>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    @if (loading()) {
      <p class="muted">در حال بارگذاری آمار…</p>
    } @else {
      <div class="cards">
        <a class="stat" routerLink="/rfqs"><span class="num">{{ rfqs() }}</span><span>درخواست خرید</span></a>
        <a class="stat" routerLink="/purchase-orders"><span class="num">{{ purchaseOrders() }}</span><span>سفارش خرید</span></a>
        <a class="stat" routerLink="/sales-orders"><span class="num">{{ salesOrders() }}</span><span>سفارش فروش (آینه)</span></a>
        <a class="stat" routerLink="/shipments"><span class="num">{{ shipments() }}</span><span>محموله</span></a>
      </div>
    }
    <p class="muted">جریان دوطرفه: RFQ ← پیش‌فاکتور ← سفارش خرید/فروش ← محموله ← مرجوعی.</p>
  </section>
  `,
  styles: `
.page { display: grid; gap: 0.75rem; padding: 0.5rem 0; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: 0.6rem; }
.stat { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.2rem; text-decoration: none; color: inherit; }
.num { font-size: 1.6rem; font-weight: 700; color: #8a6d1c; }
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
  `,
  host: { dir: 'rtl' },
})
export class DashboardComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);

  readonly rfqs = signal(0);
  readonly purchaseOrders = signal(0);
  readonly salesOrders = signal(0);
  readonly shipments = signal(0);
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
      this.purchaseOrders.set(results[1].length);
      this.salesOrders.set(results[2].length);
      this.shipments.set(results[3].length);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری آمار');
    } finally {
      this.loading.set(false);
    }
  }
}
