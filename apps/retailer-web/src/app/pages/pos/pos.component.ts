import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { formatMoneyPair } from '@jip/formatting';
import { ToastService } from '@jip/design-system-angular';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { PosTransaction } from '../../core/retailer-api.service';

/**
 * صفحه صندوق فروش (POS) اپ خرده‌فروش.
 * ثبت فروش حضوری طلا و جواهر با مبلغ کل و نرخ لحظه‌ای.
 */
@Component({
  selector: 'app-pos',
  standalone: true,
  template: `
  <section class="page">
    <h2>صندوق فروش (POS)</h2>
    <p class="page-desc">ثبت فروش حضوری طلا و جواهر: مبلغ کل و نرخ لحظه‌ای، صدور تراکنش.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <h3>فروش جدید</h3>
      <div class="form-row">
        <label>مبلغ کل (ریال) <input #pamount placeholder="5000000" inputmode="decimal" /></label>
        <label>نرخ لحظه‌ای <input #prate placeholder="1.5" inputmode="decimal" /></label>
        <button type="button" class="btn-primary" [disabled]="creating()" (click)="sell(pamount.value, prate.value)">
          {{ creating() ? 'در حال ثبت…' : 'ثبت فروش' }}
        </button>
      </div>
    </div>
    <div class="card">
      <h3>فروش‌های ثبت‌شده</h3>
      <button type="button" class="btn-outline" (click)="refresh()">به‌روزرسانی</button>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (sales().length === 0) {
        <p class="muted">فروشی ثبت نشده است.</p>
      } @else {
        <table class="tbl">
          <thead><tr><th>شناسه</th><th>مبلغ (تومان / ریال)</th><th>نرخ</th></tr></thead>
          <tbody>
            @for (t of sales(); track t.id) {
              <tr>
                <td class="mono">{{ shortId(t.id) }}</td>
                <td>{{ formatAmount(t.totalAmount) }}</td>
                <td>{{ t.rateSnapshot ?? '—' }}</td>
              </tr>
            }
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
.tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; }
.mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; }
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
  `,
  host: { dir: 'rtl' },
})
export class PosComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);

  readonly items = signal<PosTransaction[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.refresh();
  }

  sales(): PosTransaction[] {
    return this.items().filter(function (t) {
      return t.type === 'sale';
    });
  }

  formatAmount(totalRial: string): string {
    const pair = formatMoneyPair(totalRial);
    return pair.toman + ' / ' + pair.rial;
  }

  shortId(id: string): string {
    return '#' + id.slice(0, 8);
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listPosTransactions());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async sell(totalAmount: string, rateSnapshot: string): Promise<void> {
    if (totalAmount.trim().length === 0 || rateSnapshot.trim().length === 0) {
      this.error.set('مبلغ کل و نرخ لحظه‌ای الزامی‌اند.');
      this.toast.error('مبلغ کل و نرخ لحظه‌ای الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createPosTransaction({
        type: 'sale',
        total_amount: totalAmount.trim(),
        rate_snapshot: rateSnapshot.trim(),
      });
      await this.refresh();
      this.toast.success('فروش با موفقیت ثبت شد.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت فروش';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }
}
