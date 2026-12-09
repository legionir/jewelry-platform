import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { PosTransaction } from '../../core/retailer-api.service';
import { ConfirmDialogComponent, ToastService } from '@jip/design-system-angular';

/**
 * صفحه مرجوعی/تبدیل خرده‌فروش: ثبت مرجوعی متصل به سند اصلی.
 * مرجوعی به سند اصلی متصل و اثر آن قابل ردیابی است.
 */
@Component({
  selector: 'app-refunds',
  standalone: true,
  imports: [ConfirmDialogComponent],
  template: `
  <section class="page">
    <h2>مرجوعی / تبدیل</h2>
    <p class="page-desc">ثبت مرجوعی یا تبدیل کالا؛ هر سند به تراکنش اصلی متصل می‌ماند.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <h3>ثبت مرجوعی / تبدیل</h3>
      <div class="form-row">
        <label>نوع
          <select #rtype>
            <option value="return">مرجوعی</option>
            <option value="conversion">تبدیل</option>
          </select>
        </label>
        <label>مبلغ (ریال) <input #ramount placeholder="2000000" inputmode="decimal" /></label>
        <label>نرخ لحظه‌ای <input #rrate placeholder="1.5" inputmode="decimal" /></label>
        <button type="button" class="btn-primary" [disabled]="creating()" (click)="askSubmit(rtype.value, ramount.value, rrate.value)">
          {{ creating() ? 'در حال ثبت…' : 'ثبت' }}
        </button>
      </div>
    </div>
    <div class="card">
      <h3>اسناد مرجوعی / تبدیل</h3>
      <button type="button" class="btn-outline" (click)="refresh()">به‌روزرسانی</button>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (items().length === 0) {
        <p class="muted">سندی ثبت نشده است.</p>
      } @else {
        <table class="tbl">
          <thead><tr><th>شناسه</th><th>نوع</th><th>مبلغ (ریال)</th></tr></thead>
          <tbody>
            @for (t of items(); track t.id) {
              <tr>
                <td class="mono">{{ t.id }}</td>
                <td>{{ t.type === 'return' ? 'مرجوعی' : 'تبدیل' }}</td>
                <td>{{ t.totalAmount ?? '—' }}</td>
              </tr>
            }
          </tbody>
        </table>
      }
    </div>
    <jip-confirm-dialog
      [open]="pendingSubmit() !== null"
      [title]="pendingSubmit()?.type === 'return' ? 'ثبت مرجوعی' : 'ثبت تبدیل'"
      [message]="pendingSubmit()?.type === 'return' ? 'مرجوعی به مبلغ ' + (pendingSubmit()?.totalAmount ?? '') + ' ریال ثبت شود؟' : 'تبدیل به مبلغ ' + (pendingSubmit()?.totalAmount ?? '') + ' ریال ثبت شود؟'"
      confirmText="ثبت"
      cancelText="انصراف"
      [danger]="true"
      [loading]="confirmBusy()"
      (confirm)="doSubmit()"
      (cancel)="pendingSubmit.set(null)"
    ></jip-confirm-dialog>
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
.actions { display: flex; gap: 0.4rem; align-items: end; }
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
  `,
  host: { dir: 'rtl' },
})
export class RefundsComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);
  readonly items = signal<PosTransaction[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingSubmit = signal<{ type: string; totalAmount: string; rateSnapshot: string } | null>(null);
  ngOnInit(): void { void this.refresh(); }
  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const all = await this.api.listPosTransactions();
      this.items.set(
        all.filter(function (t) { return t.type === 'return' || t.type === 'conversion'; }),
      );
    } catch (err) { this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری'); }
    finally { this.loading.set(false); }
  }
  askSubmit(type: string, totalAmount: string, rateSnapshot: string): void {
    if (totalAmount.trim().length === 0 || rateSnapshot.trim().length === 0) {
      this.error.set('مبلغ و نرخ الزامی‌اند.');
      return;
    }
    this.error.set(null);
    this.pendingSubmit.set({ type, totalAmount: totalAmount.trim(), rateSnapshot: rateSnapshot.trim() });
  }

  async doSubmit(): Promise<void> {
    const pending = this.pendingSubmit();
    if (pending === null || this.confirmBusy()) {
      return;
    }
    this.confirmBusy.set(true);
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createPosTransaction({ type: pending.type, total_amount: pending.totalAmount, rate_snapshot: pending.rateSnapshot });
      this.toast.success(pending.type === 'return' ? 'مرجوعی با موفقیت ثبت شد.' : 'تبدیل با موفقیت ثبت شد.');
      this.pendingSubmit.set(null);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.confirmBusy.set(false);
      this.creating.set(false);
    }
  }
}
