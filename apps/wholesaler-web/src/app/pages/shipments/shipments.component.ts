import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { Shipment } from '../../core/wholesaler-api.service';

/**
 * صفحه ارسال‌ها (دفتر فروشنده): ثبت محموله جزئی/کامل، تغییر وضعیت
 * و مرجوعی متصل به محموله. قیمت‌ها snapshot و سند اولیه immutable است.
 */
@Component({
  selector: 'app-shipments',
  standalone: true,
  template: `
  <section class="page">
    <h2>ارسال‌ها</h2>
    <p class="page-desc">ثبت محموله برای سفارش فروش، پیگیری ارسال جزئی و مرجوعی.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <h3>ثبت محموله جدید</h3>
      <div class="form-row">
        <label>کد <input #scode placeholder="SH-001" /></label>
        <label>سازمان خریدار <input #sbuyer placeholder="org-buyer" /></label>
        <label>سفارش فروش <input #sso placeholder="sales order id" /></label>
        <label>سفارش خرید مبنا <input #spo placeholder="purchase order id" /></label>
      </div>
      <div class="form-row">
        <label>شناسه قلم <input #sline placeholder="line id" /></label>
        <label>SKU <input #ssku placeholder="sku-1" /></label>
        <label>مقدار سفارش <input #sord placeholder="10" inputmode="decimal" /></label>
        <label>مقدار ارسال <input #sshp placeholder="4" inputmode="decimal" /></label>
        <label>قیمت واحد (ریال) <input #sup placeholder="100000" inputmode="numeric" /></label>
        <button type="button" class="btn-primary" (click)="create(scode.value, sbuyer.value, sso.value, spo.value, sline.value, ssku.value, sord.value, sshp.value, sup.value)">ثبت محموله</button>
      </div>
    </div>
    <div class="card">
      <h3>فهرست محموله‌ها</h3>
      <button type="button" class="btn-outline" (click)="refresh()">به‌روزرسانی</button>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (items().length === 0) {
        <p class="muted">محموله‌ای ثبت نشده است.</p>
      } @else {
        <table class="tbl">
          <thead><tr><th>کد</th><th>سفارش فروش</th><th>وضعیت</th><th>اقدام</th></tr></thead>
          <tbody>
            @for (s of items(); track s.id) {
              <tr>
                <td>{{ s.code }}</td>
                <td class="mono">{{ s.salesOrderId }}</td>
                <td>{{ s.status }}</td>
                <td class="actions">
                  <label>وضعیت
                    <select #ts>
                      <option value="shipped">ارسال شد</option>
                      <option value="partially_delivered">تحویل جزئی</option>
                      <option value="delivered">تحویل کامل</option>
                      <option value="disputed">مغایرت</option>
                      <option value="closed">بسته</option>
                      <option value="cancelled">لغو</option>
                    </select>
                  </label>
                  <button type="button" class="btn-outline" (click)="transition(s.id, ts.value)">اعمال</button>
                  <button type="button" class="btn-link" (click)="ret(s.id)">مرجوعی</button>
                </td>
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
.btn-link { background: none; border: none; color: #a33; cursor: pointer; }
.tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; }
.mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; }
.actions { display: flex; gap: 0.4rem; align-items: end; }
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
  `,
  host: { dir: 'rtl' },
})
export class ShipmentsComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);

  readonly items = signal<Shipment[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listShipments());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async create(
    code: string,
    buyerOrganizationId: string,
    salesOrderId: string,
    sourcePurchaseOrderId: string,
    lineId: string,
    skuId: string,
    orderedQuantity: string,
    shippedQuantity: string,
    unitPriceRial: string,
  ): Promise<void> {
    const fields = [code, buyerOrganizationId, salesOrderId, sourcePurchaseOrderId, lineId, skuId, orderedQuantity, shippedQuantity, unitPriceRial];
    if (fields.some(function (f) { return f.trim().length === 0; })) {
      this.error.set('همه فیلدهای محموله الزامی‌اند.');
      return;
    }
    this.error.set(null);
    try {
      await this.api.createShipment({
        code: code.trim(),
        buyerOrganizationId: buyerOrganizationId.trim(),
        salesOrderId: salesOrderId.trim(),
        sourcePurchaseOrderId: sourcePurchaseOrderId.trim(),
        lines: [{
          lineId: lineId.trim(),
          skuId: skuId.trim(),
          orderedQuantity: orderedQuantity.trim(),
          shippedQuantity: shippedQuantity.trim(),
          unitPriceRial: unitPriceRial.trim(),
        }],
      });
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای ثبت محموله');
    }
  }

  async transition(id: string, to: string): Promise<void> {
    this.error.set(null);
    try {
      await this.api.transitionShipment(id, to);
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای تغییر وضعیت');
    }
  }

  async ret(id: string): Promise<void> {
    const lineId = globalThis.prompt('شناسه قلم مرجوعی؟', '');
    if (lineId === null || lineId.trim().length === 0) {
      return;
    }
    const qty = globalThis.prompt('مقدار مرجوعی؟', '1');
    if (qty === null || qty.trim().length === 0) {
      return;
    }
    const reason = globalThis.prompt('دلیل مرجوعی؟', 'مغایرت کالا');
    if (reason === null || reason.trim().length === 0) {
      return;
    }
    this.error.set(null);
    try {
      await this.api.createShipmentReturn(id, {
        code: 'RET-' + Date.now().toString(36),
        lines: [{ lineId: lineId.trim(), quantity: qty.trim() }],
        reason: reason.trim(),
      });
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای مرجوعی');
    }
  }
}
