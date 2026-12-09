import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { KeifiApiService } from '../../core/keifi-api.service';
import { ToastService } from '@jip/design-system-angular';
import type { PosTransaction } from '../../core/keifi-api.service';

const POS_TYPE_LABEL: Record<string, string> = {
  sale: 'فروش',
  return: 'مرجوعی',
  conversion: 'تبدیل',
};

/**
 * صفحه صندوق کیفی: فروش، مرجوعی و تبدیل. هر تراکنش، دفتر مالی و
 * وزنی را با reference صحیح به‌روزرسانی می‌کند و به سند مبنا متصل است.
 */
@Component({
  selector: 'app-pos',
  standalone: true,
  template: `
  <section class="page">
    <h2>صندوق کیفی (POS)</h2>
    <p class="page-desc">ثبت فروش، مرجوعی و تبدیل با مبلغ کل و نرخ لحظه‌ای.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <h3>تراکنش جدید</h3>
      <div class="form-row">
        <label>نوع
          <select #ptype>
            <option value="sale">فروش</option>
            <option value="return">مرجوعی</option>
            <option value="conversion">تبدیل</option>
          </select>
        </label>
        <label>مبلغ کل (ریال) <input #pamount placeholder="5000000" inputmode="decimal" /></label>
        <label>نرخ لحظه‌ای <input #prate placeholder="1.5" inputmode="decimal" /></label>
        <button type="button" class="btn-primary" [disabled]="creating()" (click)="create(ptype.value, pamount.value, prate.value)">
          {{ creating() ? 'در حال ثبت…' : 'ثبت تراکنش' }}
        </button>
      </div>
    </div>
    <div class="card">
      <h3>فهرست تراکنش‌ها</h3>
      <button type="button" class="btn-outline" (click)="refresh()">به‌روزرسانی</button>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (items().length === 0) {
        <p class="muted">تراکنشی ثبت نشده است.</p>
      } @else {
        <table class="tbl">
          <thead><tr><th>شناسه</th><th>نوع</th><th>مبلغ (ریال)</th></tr></thead>
          <tbody>
            @for (t of items(); track t.id) {
              <tr>
                <td class="mono">{{ shortId(t.id) }}</td>
                <td>{{ posTypeFa(t.type) }}</td>
                <td>{{ t.totalAmount ?? '—' }}</td>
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
input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; }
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
  private readonly api = inject(KeifiApiService);
  private readonly toast = inject(ToastService);

  readonly items = signal<PosTransaction[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);

  shortId(id: string): string {
    return '#' + id.slice(0, 8);
  }

  posTypeFa(type: string): string {
    return POS_TYPE_LABEL[type] ?? type;
  }

  ngOnInit(): void {
    void this.refresh();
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

  async create(type: string, totalAmount: string, rateSnapshot: string): Promise<void> {
    if (totalAmount.trim().length === 0 || rateSnapshot.trim().length === 0) {
      this.error.set('مبلغ کل و نرخ لحظه‌ای الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createPosTransaction({
        type,
        total_amount: totalAmount.trim(),
        rate_snapshot: rateSnapshot.trim(),
      });
      this.toast.success('تراکنش با موفقیت ثبت شد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }
}
