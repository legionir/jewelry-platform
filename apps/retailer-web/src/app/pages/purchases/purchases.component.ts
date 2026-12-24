import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { PurchaseOrder } from '../../core/retailer-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { ToastService, AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective } from '@jip/design-system-angular';

/**
 * صفحه خرید کالا خرده‌فروش: ثبت سفارش خرید از تأمین‌کننده
 * و دریافت رسید کالا همراه با کنترل وزن و عیار.
 */
@Component({
  selector: 'app-purchases',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective],
  template: `
  <section class="page">
    <jip-page-header title="خرید / رسید کالا" subtitle="ثبت سفارش خرید از تأمین‌کننده و پیگیری وضعیت رسید."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <h3>سفارش خرید جدید</h3>
      <div class="form-row">
        <label>کد <input #pcode placeholder="PO-R-001" /></label>
        <label>سازمان تأمین‌کننده <input #psup placeholder="org-supplier" /></label>
      </div>
      <div class="form-row">
        <label>SKU <input #psku placeholder="sku-1" /></label>
        <label>مقدار <input #pqty placeholder="10" inputmode="decimal" /></label>
        <label>قیمت واحد (ریال) <input #pprice placeholder="100000" inputmode="numeric" /></label>
        <jip-button variant="secondary" (clicked)="addLine(psku.value, pqty.value, pprice.value); psku.value=''; pqty.value=''; pprice.value=''">افزودن قلم</jip-button>
      </div>
      @if (lines().length > 0) {
        <ul class="lines">
          @for (l of lines(); track l.skuId) {
            <li>{{ l.skuId }} — {{ l.quantity }} × {{ l.unitPriceRial }} ریال
              <jip-button variant="ghost" size="sm" (clicked)="removeLine(l.skuId)">حذف</jip-button>
            </li>
          }
        </ul>
      }
      <jip-button variant="primary" [disabled]="creating()" (clicked)="create(pcode.value, psup.value)">
        {{ creating() ? 'در حال ثبت…' : 'ثبت سفارش' }}
      </jip-button>
    </jip-card>
    <jip-card>
      <h3>فهرست سفارش‌ها</h3>
      <jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (items().length === 0) {
        <jip-empty-state title="سفارشی ثبت نشده است."></jip-empty-state>
      } @else {
        <jip-table [columns]="columns" [rows]="items()">
          <ng-template jipCell="lines" let-o>{{ o.lines.length }}</ng-template>
        </jip-table>
      }
    </jip-card>
  </section>
  `,
  host: { dir: 'rtl' },
})
export class PurchasesComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);
  readonly columns: TableColumn[] = [
    { key: 'code', label: 'کد' },
    { key: 'supplier', label: 'تأمین‌کننده' },
    { key: 'status', label: 'وضعیت' },
    { key: 'lines', label: 'اقلام' },
  ];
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
