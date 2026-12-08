import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { PosTransaction } from '../../core/retailer-api.service';

/**
 * صفحه مالی خرده‌فروش: نمای فروش، مرجوعی و خالص صندوق
 * از تراکنش‌های واقعی POS.
 */
@Component({
  selector: 'app-finance',
  standalone: true,
  template: `
  <section class="page">
    <h2>مالی و گزارش صندوق</h2>
    <p class="page-desc">جمع‌بندی فروش، مرجوعی/تبدیل و خالص صندوق از تراکنش‌های واقعی.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <button type="button" class="btn-outline" (click)="refresh()">به‌روزرسانی</button>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else {
        <table class="tbl">
          <tbody>
            <tr><td>جمع فروش (ریال)</td><td class="total">{{ totalSales() }}</td></tr>
            <tr><td>جمع مرجوعی / تبدیل (ریال)</td><td class="total">{{ totalRefunds() }}</td></tr>
            <tr><td>خالص صندوق (ریال)</td><td class="total">{{ net() }}</td></tr>
            <tr><td>تعداد تراکنش‌ها</td><td>{{ items().length }}</td></tr>
          </tbody>
        </table>
      }
    </div>
  </section>
  `,
  styles: `
.page { display: grid; gap: 0.75rem; padding: 0.5rem 0; }
.page-desc { margin: 0; color: #555; }
.card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; }
.form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; }
label { display: grid; gap: 0.2rem; font-size: 0.85rem; }
input { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; }
.btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; }
.btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; }
.btn-link { background: none; border: none; color: #a33; cursor: pointer; }
.tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; }
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
.lines { margin: 0; padding-inline-start: 1.2rem; }
.total { font-weight: 700; }
  `,
  host: { dir: 'rtl' },
})
export class FinanceComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  readonly items = signal<PosTransaction[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  ngOnInit(): void { void this.refresh(); }
  private sumOf(type: string): number {
    let total = 0;
    const list = this.items();
    for (const t of list) {
      if (t.type === type) {
        const n = Number(t.total_amount);
        if (Number.isFinite(n)) { total += n; }
      }
    }
    return total;
  }
  totalSales(): number {
    let total = this.sumOf('sale');
    return total;
  }
  totalRefunds(): number {
    return this.sumOf('return') + this.sumOf('conversion');
  }
  net(): number {
    return this.totalSales() - this.totalRefunds();
  }
  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try { this.items.set(await this.api.listPosTransactions()); }
    catch (err) { this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری'); }
    finally { this.loading.set(false); }
  }
}
