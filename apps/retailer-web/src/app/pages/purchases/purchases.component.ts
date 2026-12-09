import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { PurchaseOrder } from '../../core/retailer-api.service';
import { ToastService } from '@jip/design-system-angular';

/**
 * صفحه خرید کالا خرده‌فروش: ثبت سفارش خرید از تأمین‌کننده
 * و دریافت رسید کالا همراه با کنترل وزن و عیار.
 */
@Component({
  selector: 'app-purchases',
  standalone: true,
  template: `
  <section class="page">
    <h2>خرید / رسید کالا</h2>
    <p class="page-desc">ثبت سفارش خرید از تأمین‌کننده و پیگیری وضعیت رسید.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <h3>سفارش خرید جدید</h3>
      <div class="form-row">
        <label>کد <input #pcode placeholder="PO-R-001" /></label>
        <label>سازمان تأمین‌کننده <input #psup placeholder="org-supplier" /></label>
      </div>
      <div class="form-row">
        <label>SKU <input #psku placeholder="sku-1" /></label>
        <label>مقدار <input #pqty placeholder="10" inputmode="decimal" /></label>
        <label>قیمت واحد (ریال) <input #pprice placeholder="100000" inputmode="numeric" /></label>
        <button type="button" class="btn-outline" (click)="addLine(psku.value, pqty.value, pprice.value); psku.value=''; pqty.value=''; pprice.value=''">افزودن قلم</button>
      </div>
      @if (lines().length > 0) {
        <ul class="lines">
          @for (l of lines(); track l.skuId) {
            <li>{{ l.skuId }} — {{ l.quantity }} × {{ l.unitPriceRial }} ریال
              <button type="button" class="btn-link" (click)="removeLine(l.skuId)">حذف</button>
            </li>
          }
        </ul>
      }
      <button type="button" class="btn-primary" [disabled]="creating()" (click)="create(pcode.value, psup.value)">
        {{ creating() ? 'در حال ثبت…' : 'ثبت سفارش' }}
      </button>
    </div>
    <div class="card">
      <h3>فهرست سفارش‌ها</h3>
      <button type="button" class="btn-outline" (click)="refresh()">به‌روزرسانی</button>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (items().length === 0) {
        <p class="muted">سفارشی ثبت نشده است.</p>
      } @else {
        <table class="tbl">
          <thead><tr><th>کد</th><th>تأمین‌کننده</th><th>وضعیت</th><th>اقلام</th></tr></thead>
          <tbody>
            @for (o of items(); track o.id) {
              <tr>
                <td>{{ o.code }}</td>
                <td>{{ o.supplierOrganizationId }}</td>
                <td>{{ o.status }}</td>
                <td>{{ o.lines.length }}</td>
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
export class PurchasesComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);
  readonly items = signal<PurchaseOrder[]>([]);
  readonly lines = signal<Array<{ skuId: string; quantity: string; unitPriceRial: string }>>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);
  ngOnInit(): void { void this.refresh(); }
  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try { this.items.set(await this.api.listPurchaseOrders()); }
    catch (err) { this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری'); }
    finally { this.loading.set(false); }
  }
  addLine(skuId: string, quantity: string, unitPriceRial: string): void {
    if (skuId.trim().length === 0 || quantity.trim().length === 0 || unitPriceRial.trim().length === 0) { return; }
    const line = { skuId: skuId.trim(), quantity: quantity.trim(), unitPriceRial: unitPriceRial.trim() };
    this.lines.update(function (prev) { return prev.concat([line]); });
  }
  removeLine(skuId: string): void {
    this.lines.update(function (prev) { return prev.filter(function (l) { return l.skuId !== skuId; }); });
  }
  async create(code: string, supplierOrganizationId: string): Promise<void> {
    if (code.trim().length === 0 || supplierOrganizationId.trim().length === 0 || this.lines().length === 0) {
      this.error.set('کد، تأمین‌کننده و دست‌کم یک قلم الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createPurchaseOrder({ code: code.trim(), supplierOrganizationId: supplierOrganizationId.trim(), lines: this.lines() });
      this.lines.set([]);
      this.toast.success('سفارش خرید با موفقیت ثبت شد.');
      await this.refresh();
    } catch (err) { const message = err instanceof Error ? err.message : 'خطای ثبت'; this.error.set(message); this.toast.error(message); }
    finally { this.creating.set(false); }
  }
}
