import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { ChangeRequest, PurchaseOrder, PurchaseOrderLine, QuotationLine } from '../../core/wholesaler-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, ToastService, TableComponent, TableCellDirective, InputComponent, SelectComponent } from '@jip/design-system-angular';

interface PendingOp {
  kind: 'submit' | 'transition' | 'receipt' | 'return' | 'decide';
  title: string;
  message: string;
  confirmText: string;
  danger: boolean;
  id?: string;
  to?: string;
  approve?: boolean;
  receiptArgs?: { lineId: string; quantity: string; unitPriceRial: string };
  returnArgs?: { receiptId: string; lineId: string; quantity: string; unitPriceRial: string };
}

/**
 * صفحه سفارش‌های خرید بنکدار: ثبت، ارسال، تغییر وضعیت، دریافت جزئی،
 * مرجوعی و درخواست‌های تغییر. هر طرف دفتر مستقل خود را دارد.
 */
@Component({
  selector: 'app-purchase-orders',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent, SelectComponent],
  template: `
  <section class="page">
    <jip-page-header title="سفارش‌های خرید" subtitle="ثبت سفارش از تأمین‌کننده، دریافت جزئی کالا و مرجوعی با محاسبه باقی‌مانده."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <h3>ثبت سفارش جدید</h3>
      <div class="form-row">
        <jip-input label="کد" name="pcode" placeholder="PO-001" [value]="code()" (valueChange)="code.set($event)"></jip-input>
        <jip-input label="سازمان تأمین‌کننده" name="psup" placeholder="org-supplier" [value]="supplierOrganizationId()" (valueChange)="supplierOrganizationId.set($event)"></jip-input>
        <jip-input label="پیش‌فاکتور مبنا (اختیاری)" name="psrc" placeholder="quotation id" [value]="sourceQuotationId()" (valueChange)="sourceQuotationId.set($event)"></jip-input>
      </div>
      <div class="form-row">
        <jip-input label="SKU" name="psku" placeholder="sku-1" [value]="lineSku()" (valueChange)="lineSku.set($event)"></jip-input>
        <jip-input label="مقدار" name="pqty" placeholder="10" inputmode="decimal" [value]="lineQty()" (valueChange)="lineQty.set($event)"></jip-input>
        <jip-input label="قیمت واحد (ریال)" name="pprice" placeholder="100000" inputmode="numeric" [value]="linePrice()" (valueChange)="linePrice.set($event)"></jip-input>
        <jip-button variant="secondary" (clicked)="addLineDraft()">افزودن قلم</jip-button>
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
      <jip-button variant="primary" [disabled]="creating()" (clicked)="create(code(), supplierOrganizationId(), sourceQuotationId())">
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
          <ng-template jipCell="actions" let-o>
            <div class="actions">
              <jip-button variant="secondary" (clicked)="select(o.id)">جزئیات</jip-button>
              @if (o.status === 'draft') {
                <jip-button variant="ghost" size="sm" (clicked)="askSubmit(o.id)">ارسال</jip-button>
              }
            </div>
          </ng-template>
        </jip-table>
      }
    </jip-card>
    @if (detail() !== null) {
      <jip-card>
        <h3>جزئیات سفارش {{ detail()?.code }}</h3>
        <p class="muted">وضعیت: {{ detail()?.status }} — شناسه: <span class="mono">{{ detail()?.id }}</span></p>
        <div class="form-row">
          <jip-select label="تغییر وضعیت" name="nextStatus" [options]="transitionOptions" [value]="nextStatus()" (valueChange)="nextStatus.set($event)"></jip-select>
          <jip-button variant="secondary" (clicked)="askTransition(nextStatus())">اعمال وضعیت</jip-button>
        </div>
        <h4>ثبت دریافت جزئی</h4>
        <div class="form-row">
          <jip-input label="شناسه قلم" name="rline" placeholder="line id" [value]="receiptLine()" (valueChange)="receiptLine.set($event)"></jip-input>
          <jip-input label="مقدار" name="rqty" placeholder="4" inputmode="decimal" [value]="receiptQty()" (valueChange)="receiptQty.set($event)"></jip-input>
          <jip-input label="قیمت واحد (ریال)" name="rprice" placeholder="100000" inputmode="numeric" [value]="receiptPrice()" (valueChange)="receiptPrice.set($event)"></jip-input>
          <jip-button variant="secondary" (clicked)="askReceipt(receiptLine(), receiptQty(), receiptPrice())">ثبت دریافت</jip-button>
        </div>
        <h4>ثبت مرجوعی</h4>
        <div class="form-row">
          <jip-input label="شناسه رسید" name="rtid" placeholder="receipt id" [value]="returnReceiptId()" (valueChange)="returnReceiptId.set($event)"></jip-input>
          <jip-input label="شناسه قلم" name="rtline" placeholder="line id" [value]="returnLine()" (valueChange)="returnLine.set($event)"></jip-input>
          <jip-input label="مقدار" name="rtqty" placeholder="1" inputmode="decimal" [value]="returnQty()" (valueChange)="returnQty.set($event)"></jip-input>
          <jip-input label="قیمت واحد (ریال)" name="rtprice" placeholder="100000" inputmode="numeric" [value]="returnPrice()" (valueChange)="returnPrice.set($event)"></jip-input>
          <jip-button variant="secondary" (clicked)="askReturn(returnReceiptId(), returnLine(), returnQty(), returnPrice())">ثبت مرجوعی</jip-button>
        </div>
        <h4>اقلام سفارش</h4>
        <ul class="lines">
          @for (l of (detail()?.lines ?? []); track lineKey(l)) {
            <li><span class="mono">{{ lineKey(l) }}</span> — {{ l.skuId }} × {{ l.quantity }}</li>
          }
        </ul>
        <h4>درخواست‌های تغییر</h4>
        @if (changes().length === 0) {
        <jip-empty-state title="درخواست بازی وجود ندارد."></jip-empty-state>
        } @else {
          <jip-table [columns]="changeColumns" [rows]="changes()">
            <ng-template jipCell="id" let-c><span class="mono">{{ c.id }}</span></ng-template>
            <ng-template jipCell="actions" let-c>
              <div class="actions">
                @if (c.status === 'pending') {
                  <jip-button variant="secondary" (clicked)="askDecide(c.id, true)">تأیید</jip-button>
                  <jip-button variant="ghost" size="sm" (clicked)="askDecide(c.id, false)">رد</jip-button>
                }
              </div>
            </ng-template>
          </jip-table>
        }
      </jip-card>
    }
    <jip-confirm-dialog
      [open]="pendingOp() !== null"
      [title]="pendingOp()?.title ?? ''"
      [message]="pendingOp()?.message ?? ''"
      [confirmText]="pendingOp()?.confirmText ?? 'تأیید'"
      cancelText="انصراف"
      [danger]="pendingOp()?.danger ?? false"
      [loading]="confirmBusy()"
      (confirm)="doPending()"
      (cancel)="pendingOp.set(null)"
    ></jip-confirm-dialog>
  </section>
  `,
  styles: `    h4 { margin: var(--space-3) 0 0; }
  `,
  host: { dir: 'rtl' },
})
export class PurchaseOrdersComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [{ key: 'code', label: 'کد' }, { key: 'supplier', label: 'تأمین‌کننده' }, { key: 'status', label: 'وضعیت' }, { key: 'lines', label: 'اقلام' }, { key: 'actions', label: 'اقدام' }];

  readonly changeColumns: TableColumn[] = [{ key: 'id', label: 'شناسه' }, { key: 'status', label: 'وضعیت' }, { key: 'reason', label: 'دلیل' }, { key: 'actions', label: 'اقدام' }];

  readonly items = signal<PurchaseOrder[]>([]);
  readonly lines = signal<QuotationLine[]>([]);
  readonly detail = signal<PurchaseOrder | null>(null);
  readonly changes = signal<ChangeRequest[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingOp = signal<PendingOp | null>(null);
  readonly code = signal('');
  readonly supplierOrganizationId = signal('');
  readonly sourceQuotationId = signal('');
  readonly lineSku = signal('');
  readonly lineQty = signal('');
  readonly linePrice = signal('');
  readonly nextStatus = signal('accepted');
  readonly receiptLine = signal('');
  readonly receiptQty = signal('');
  readonly receiptPrice = signal('');
  readonly returnReceiptId = signal('');
  readonly returnLine = signal('');
  readonly returnQty = signal('');
  readonly returnPrice = signal('');
  readonly transitionOptions = [
    { value: 'accepted', label: 'پذیرش' },
    { value: 'in_progress', label: 'در جریان' },
    { value: 'fulfilled', label: 'تحقق‌یافته' },
    { value: 'closed', label: 'بسته' },
    { value: 'rejected', label: 'رد' },
    { value: 'cancelled', label: 'لغو' },
  ];

  ngOnInit(): void {
    void this.refresh();
  }

  lineKey(l: PurchaseOrderLine): string {
    if (typeof l.id === 'string' && l.id.length > 0) {
      return l.id;
    }
    if (typeof l.lineId === 'string' && l.lineId.length > 0) {
      return l.lineId;
    }
    return l.skuId;
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listPurchaseOrders());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  addLineDraft(): void {
    this.addLine(this.lineSku(), this.lineQty(), this.linePrice());
    this.lineSku.set('');
    this.lineQty.set('');
    this.linePrice.set('');
  }

  addLine(skuId: string, quantity: string, unitPriceRial: string): void {
    if (skuId.trim().length === 0 || quantity.trim().length === 0 || unitPriceRial.trim().length === 0) {
      return;
    }
    const line: QuotationLine = { skuId: skuId.trim(), quantity: quantity.trim(), unitPriceRial: unitPriceRial.trim() };
    this.lines.update(function (prev) {
      return prev.concat([line]);
    });
  }

  removeLine(skuId: string): void {
    this.lines.update(function (prev) {
      return prev.filter(function (l) {
        return l.skuId !== skuId;
      });
    });
  }

  async create(code: string, supplierOrganizationId: string, sourceQuotationId: string): Promise<void> {
    if (code.trim().length === 0 || supplierOrganizationId.trim().length === 0 || this.lines().length === 0) {
      this.error.set('کد، تأمین‌کننده و دست‌کم یک قلم الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      const src = sourceQuotationId.trim();
      await this.api.createPurchaseOrder({
        code: code.trim(),
        supplierOrganizationId: supplierOrganizationId.trim(),
        sourceQuotationId: src.length === 0 ? null : src,
        lines: this.lines(),
      });
      this.lines.set([]);
      this.toast.success('سفارش با موفقیت ثبت شد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }

  askSubmit(id: string): void {
    this.error.set(null);
    this.pendingOp.set({
      kind: 'submit',
      title: 'ارسال سفارش',
      message: 'این سفارش برای تأمین‌کننده ارسال شود؟',
      confirmText: 'ارسال',
      danger: false,
      id,
    });
  }

  askTransition(to: string): void {
    const d = this.detail();
    if (d === null) {
      return;
    }
    if (to === 'rejected' || to === 'cancelled') {
      this.error.set(null);
      this.pendingOp.set({
        kind: 'transition',
        title: 'تغییر وضعیت سفارش',
        message: 'وضعیت سفارش به «' + (to === 'rejected' ? 'ردشده' : 'لغوشده') + '» تغییر کند؟ این عمل قطعی است.',
        confirmText: 'تأیید',
        danger: true,
        to,
      });
      return;
    }
    void this.guarded(function (api) {
      return api.transitionPurchaseOrder((d as PurchaseOrder).id, to);
    }, true, 'وضعیت سفارش تغییر کرد.');
  }

  askReceipt(lineId: string, quantity: string, unitPriceRial: string): void {
    const d = this.detail();
    if (d === null || lineId.trim().length === 0) {
      return;
    }
    this.error.set(null);
    this.pendingOp.set({
      kind: 'receipt',
      title: 'ثبت دریافت',
      message: 'دریافت این قلم ثبت شود؟ موجودی افزایش می‌یابد.',
      confirmText: 'ثبت دریافت',
      danger: false,
      receiptArgs: { lineId: lineId.trim(), quantity: quantity.trim(), unitPriceRial: unitPriceRial.trim() },
    });
  }

  askReturn(receiptId: string, lineId: string, quantity: string, unitPriceRial: string): void {
    const d = this.detail();
    if (d === null || receiptId.trim().length === 0 || lineId.trim().length === 0) {
      return;
    }
    this.error.set(null);
    this.pendingOp.set({
      kind: 'return',
      title: 'ثبت مرجوعی',
      message: 'مرجوعی این قلم ثبت شود؟',
      confirmText: 'ثبت مرجوعی',
      danger: true,
      returnArgs: {
        receiptId: receiptId.trim(),
        lineId: lineId.trim(),
        quantity: quantity.trim(),
        unitPriceRial: unitPriceRial.trim(),
      },
    });
  }

  askDecide(id: string, approve: boolean): void {
    this.error.set(null);
    this.pendingOp.set({
      kind: 'decide',
      title: approve ? 'تأیید تغییر' : 'رد تغییر',
      message: approve ? 'این درخواست تغییر تأیید شود؟' : 'این درخواست تغییر رد شود؟',
      confirmText: approve ? 'تأیید' : 'رد',
      danger: !approve,
      id,
      approve,
    });
  }

  async doPending(): Promise<void> {
    const op = this.pendingOp();
    const d = this.detail();
    if (op === null || this.confirmBusy()) {
      return;
    }
    this.confirmBusy.set(true);
    try {
      if (op.kind === 'submit' && op.id !== undefined) {
        await this.guarded((api) => api.submitPurchaseOrder(op.id as string), false, 'سفارش با موفقیت ارسال شد.');
      } else if (op.kind === 'transition' && d !== null && op.to !== undefined) {
        await this.guarded((api) => api.transitionPurchaseOrder((d as PurchaseOrder).id, op.to as string), true, 'وضعیت سفارش تغییر کرد.');
      } else if (op.kind === 'receipt' && d !== null && op.receiptArgs !== undefined) {
        const a = op.receiptArgs;
        await this.guarded((api) => api.recordReceipt((d as PurchaseOrder).id, a), true, 'دریافت ثبت شد.');
      } else if (op.kind === 'return' && d !== null && op.returnArgs !== undefined) {
        const a = op.returnArgs;
        await this.guarded((api) => api.recordReturn((d as PurchaseOrder).id, a), true, 'مرجوعی ثبت شد.');
      } else if (op.kind === 'decide' && op.id !== undefined && op.approve !== undefined) {
        await this.decideChange(op.id, op.approve);
      } else {
        return;
      }
      this.pendingOp.set(null);
    } finally {
      this.confirmBusy.set(false);
    }
  }

  async select(id: string): Promise<void> {
    this.error.set(null);
    try {
      this.detail.set(await this.api.getPurchaseOrder(id));
      const all = await this.api.listChangeRequests();
      this.changes.set(
        all.filter(function (c) {
          return c.purchaseOrderId === id;
        }),
      );
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای جزئیات');
    }
  }

  async decideChange(id: string, approve: boolean): Promise<void> {
    this.error.set(null);
    try {
      await this.api.decideChangeRequest(id, approve);
      this.toast.success(approve ? 'تغییر تأیید شد.' : 'تغییر رد شد.');
      const d = this.detail();
      if (d !== null) {
        await this.select(d.id);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای تصمیم';
      this.error.set(message);
      this.toast.error(message);
    }
  }

  private async guarded(
    run: (api: WholesalerApiService) => Promise<PurchaseOrder>,
    reloadDetail: boolean = false,
    okMessage: string = 'عملیات با موفقیت انجام شد.',
  ): Promise<void> {
    this.error.set(null);
    try {
      const updated = await run(this.api);
      if (reloadDetail) {
        this.detail.set(updated);
      }
      this.toast.success(okMessage);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای عملیات';
      this.error.set(message);
      this.toast.error(message);
    }
  }
}
