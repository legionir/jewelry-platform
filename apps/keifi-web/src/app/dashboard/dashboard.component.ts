import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KeifiApiService } from '../core/keifi-api.service';

/**
 * داشبورد کیفی: شمارش زنده قالب‌ها، معاملات، تراکنش‌های صندوق
 * و سفارش‌های تعمیر از backend واقعی + میانبر ناوبری.
 */
@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink],
  template: `
  <section class="page">
    <h2>داشبورد کیفی</h2>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    @if (loading()) {
      <p class="muted">در حال بارگذاری آمار…</p>
    } @else {
      <div class="cards">
        <a class="stat" routerLink="/trade-templates"><span class="num">{{ templates() }}</span><span>قالب معامله</span></a>
        <a class="stat" routerLink="/trades"><span class="num">{{ trades() }}</span><span>معامله</span></a>
        <a class="stat" routerLink="/pos"><span class="num">{{ pos() }}</span><span>تراکنش صندوق</span></a>
        <a class="stat" routerLink="/repairs"><span class="num">{{ repairs() }}</span><span>تعمیر / سفارش</span></a>
      </div>
    }
    <p class="muted">توافق بدون تحویل تأییدشده، موجودی فیزیکی را تغییر نمی‌دهد.</p>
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
  private readonly api = inject(KeifiApiService);

  readonly templates = signal(0);
  readonly trades = signal(0);
  readonly pos = signal(0);
  readonly repairs = signal(0);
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
        this.api.listTemplates(),
        this.api.listTrades(),
        this.api.listPosTransactions(),
        this.api.listRepairOrders(),
      ]);
      this.templates.set(results[0].length);
      this.trades.set(results[1].length);
      this.pos.set(results[2].length);
      this.repairs.set(results[3].length);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری آمار');
    } finally {
      this.loading.set(false);
    }
  }
}
