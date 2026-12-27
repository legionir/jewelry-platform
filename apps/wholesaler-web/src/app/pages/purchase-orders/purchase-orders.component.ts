import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent, BadgeComponent, ButtonComponent, CardComponent, ConfirmDialogComponent,
  EmptyStateComponent, FormRowComponent, InputComponent, LoadingStateComponent, PageHeaderComponent,
  SelectComponent, TableCellDirective, TableComponent, ToastService,
} from '@jip/design-system-angular';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { ChangeRequest, PurchaseOrder, PurchaseOrderLine, QuotationLine } from '../../core/wholesaler-api.service';
import {
  dateLabel as faDateLabel, digits as faDigits, formatQty as faFormatQty, money as faMoney, sumLinesLabel,
} from '../format-helpers';
import { ORDER_ALLOWED_NEXT, PURCHASE_ORDER_STATUS_LABEL, nextOptionsFor, purchaseOrderStatusVariant } from '../status-labels';
import type { StatusVariant } from '../status-labels';

interface PendingOp {
  kind: 'submit' | 'transition' | 'receipt' | 'return' | 'decide';
  title: string; message: string; confirmText: string; danger: boolean;
  id?: string; to?: string; reason?: string; approve?: boolean;
  receiptArgs?: { lineId: string; quantity: string; unitPriceRial: string };
  returnArgs?: { receiptId: string; lineId: string; quantity: string; unitPriceRial: string };
}
type PurchaseRow = { id: string; code: string; supplier: string; amountLabel: string; statusLabel: string; statusVariant: StatusVariant; dateLabel: string };
type PurchaseLineRow = { key: string; description: string; orderedLabel: string; receivedLabel: string; remainingLabel: string; returnedLabel: string; remaining: number };

/** صفحه سفارش‌های خرید بنکدار: ثبت، تغییر وضعیت، دریافت جزئی، مرجوعی و درخواست تغییر. */
@Component({
  selector: 'app-purchase-orders',
  standalone: true,
  imports: [
    AlertComponent, BadgeComponent, ButtonComponent, CardComponent, ConfirmDialogComponent,
    EmptyStateComponent, FormRowComponent, InputComponent, LoadingStateComponent, PageHeaderComponent,
    SelectComponent, TableCellDirective, TableComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <jip-page-header [level]="1" title="سفارش‌های خرید" subtitle="ثبت سفارش از تأمین‌کننده، دریافت جزئی کالا و مرجوعی با محاسبه باقی‌مانده.">
        <jip-button variant="primary" (clicked)="scrollToForm()">ثبت سفارش جدید</jip-button>
      </jip-page-header>
      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''" actionLabel="تلاش مجدد" (action)="refresh()"></jip-alert>
      }
      <jip-card padding="lg" id="po-form">
        <div class="section-head">
          <h2 class="section-title">ثبت سفارش جدید</h2>
          <span class="muted">{{ digits(lines().length) }} قلم</span>
        </div>
        <jip-form-row>
          <jip-input label="کد سفارش" name="poCode" placeholder="PO-001" [value]="code()" (valueChange)="code.set($event)"></jip-input>
          <jip-input label="تأمین‌کننده" name="poSupplier" placeholder="org-supplier" [value]="supplierOrganizationId()" (valueChange)="supplierOrganizationId.set($event)"></jip-input>
          <jip-input label="پیش‌فاکتور مبنا (اختیاری)" name="poSource" placeholder="quotation id" [value]="sourceQuotationId()" (valueChange)="sourceQuotationId.set($event)"></jip-input>
        </jip-form-row>
        <div class="section-head"><h3 class="section-title">شرح اقلام</h3></div>
        <jip-form-row>
          <jip-input label="شناسه کالا (SKU)" name="poSku" placeholder="sku-1" [value]="lineSku()" (valueChange)="lineSku.set($event)"></jip-input>
          <jip-input label="تعداد" name="poQty" placeholder="10" inputmode="decimal" [value]="lineQty()" (valueChange)="lineQty.set($event)"></jip-input>
          <jip-input label="قیمت واحد (ریال)" name="poPrice" placeholder="100000" inputmode="numeric" [value]="linePrice()" (valueChange)="linePrice.set($event)"></jip-input>
          <jip-button variant="secondary" (clicked)="addLineDraft()">افزودن قلم</jip-button>
        </jip-form-row>
        @if (lines().length > 0) {
          <ul class="lines">
            @for (l of lines(); track $index) {
              <li>
                <span class="mono">{{ l.skuId }}</span> — {{ formatQty(l.quantity) }} × {{ money(l.unitPriceRial) }}
                <jip-button variant="ghost" size="sm" (clicked)="removeLine($index)">حذف</jip-button>
              </li>
            }
          </ul>
        }
        <jip-form-row>
          <jip-input label="مبلغ (ریال)" name="poTotal" [readonly]="true" [value]="draftTotal()"></jip-input>
        </jip-form-row>
        <jip-button variant="primary" [disabled]="creating()" (clicked)="create()">{{ creating() ? 'در حال ثبت…' : 'ثبت سفارش' }}</jip-button>
      </jip-card>
      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">فهرست سفارش‌ها</h2>
          <jip-button variant="secondary" size="sm" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
        </div>
        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری سفارش‌ها…"></jip-loading-state>
        } @else if (items().length === 0) {
          <jip-empty-state title="سفارشی ثبت نشده است." description="از فرم بالا اولین سفارش خرید را ثبت کنید." actionLabel="ثبت سفارش جدید" (action)="scrollToForm()"></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()" emptyMessage="سفارشی ثبت نشده است.">
            <ng-template jipCell="code" let-o><span class="mono">{{ o.code }}</span></ng-template>
            <ng-template jipCell="status" let-o><jip-badge [variant]="o.statusVariant" [label]="o.statusLabel"></jip-badge></ng-template>
            <ng-template jipCell="actions" let-o>
              <div class="actions">
                <jip-button variant="ghost" size="sm" (clicked)="select(o.id)">{{ detail()?.id === o.id ? 'بستن' : 'جزئیات' }}</jip-button>
              </div>
            </ng-template>
          </jip-table>
        }
      </jip-card>
      @if (detail(); as order) {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">جزئیات سفارش <span class="mono">{{ order.code }}</span></h2>
            <jip-button variant="ghost" size="sm" (clicked)="closeDetail()">بستن</jip-button>
          </div>
          <dl class="details">
            <div class="row"><dt>کد</dt><dd class="mono">{{ order.code }}</dd></div>
            <div class="row"><dt>تأمین‌کننده</dt><dd>{{ order.supplierOrganizationId }}</dd></div>
            <div class="row"><dt>وضعیت</dt><dd><jip-badge [variant]="statusVariant(order.status)" [label]="statusLabel(order.status)"></jip-badge></dd></div>
            <div class="row"><dt>باقی‌مانده</dt><dd>{{ remainingSummary() }}</dd></div>
            <div class="row"><dt>مبلغ کل</dt><dd>{{ orderAmountLabel(order) }}</dd></div>
            <div class="row"><dt>تاریخ ثبت</dt><dd>{{ dateLabel(order.createdAt) }}</dd></div>
          </dl>
          <div class="section-head"><h3 class="section-title">تغییر وضعیت</h3></div>
          @if (order.status === 'draft') {
            <jip-button variant="secondary" size="sm" (clicked)="askSubmit(order.id)">ارسال</jip-button>
          } @else if (transitionOptions().length > 0) {
            <jip-form-row>
              <jip-select label="وضعیت بعدی" name="poNextStatus" [options]="transitionOptions()" [value]="nextStatus()" (valueChange)="setNextStatus($event)"></jip-select>
              <jip-button variant="secondary" (clicked)="askTransition(nextStatus())">اعمال وضعیت</jip-button>
            </jip-form-row>
            @if (needsReason()) {
              <jip-form-row>
                <jip-input label="دلیل رد/لغو" name="poReason" placeholder="دلیل را وارد کنید" [value]="transitionReason()" (valueChange)="transitionReason.set($event)"></jip-input>
              </jip-form-row>
            }
          } @else {
            <p class="muted">برای این وضعیت انتقال بعدی تعریف نشده است.</p>
          }
          <div class="section-head"><h3 class="section-title">اقلام سفارش</h3></div>
          <jip-table [columns]="lineColumns" [rows]="lineRows()" emptyMessage="قلمی ثبت نشده است.">
            <ng-template jipCell="description" let-l><span class="mono">{{ l.description }}</span></ng-template>
          </jip-table>
          <div class="section-head"><h3 class="section-title">ثبت دریافت جزئی</h3></div>
          <jip-form-row>
            <jip-input label="شناسه قلم" name="receiptLine" placeholder="line id" [value]="receiptLine()" (valueChange)="receiptLine.set($event)"></jip-input>
            <jip-input label="مقدار دریافت" name="receiptQty" placeholder="4" inputmode="decimal" [value]="receiptQty()" (valueChange)="receiptQty.set($event)"></jip-input>
            <jip-input label="قیمت واحد (ریال)" name="receiptPrice" placeholder="100000" inputmode="numeric" [value]="receiptPrice()" (valueChange)="receiptPrice.set($event)"></jip-input>
            <jip-button variant="secondary" (clicked)="askReceipt(receiptLine(), receiptQty(), receiptPrice())">ثبت دریافت</jip-button>
          </jip-form-row>
          <div class="section-head"><h3 class="section-title">ثبت مرجوعی</h3></div>
          <jip-form-row>
            <jip-input label="شناسه رسید" name="returnReceiptId" placeholder="receipt id" [value]="returnReceiptId()" (valueChange)="returnReceiptId.set($event)"></jip-input>
            <jip-input label="شناسه قلم" name="returnLine" placeholder="line id" [value]="returnLine()" (valueChange)="returnLine.set($event)"></jip-input>
            <jip-input label="مقدار مرجوعی" name="returnQty" placeholder="1" inputmode="decimal" [value]="returnQty()" (valueChange)="returnQty.set($event)"></jip-input>
            <jip-input label="قیمت واحد (ریال)" name="returnPrice" placeholder="100000" inputmode="numeric" [value]="returnPrice()" (valueChange)="returnPrice.set($event)"></jip-input>
            <jip-button variant="danger" size="sm" (clicked)="askReturn()">ثبت مرجوعی</jip-button>
          </jip-form-row>
          <div class="section-head"><h3 class="section-title">درخواست‌های تغییر</h3></div>
          @if (changes().length === 0) {
            <jip-empty-state title="درخواست بازی وجود ندارد."></jip-empty-state>
          } @else {
            <jip-table [columns]="changeColumns" [rows]="changes()" emptyMessage="درخواست بازی وجود ندارد.">
              <ng-template jipCell="id" let-c><span class="mono">{{ c.id }}</span></ng-template>
              <ng-template jipCell="actions" let-c>
                <div class="actions">
                  @if (c.status === 'pending') {
                    <jip-button variant="secondary" size="sm" (clicked)="askDecide(c.id, true)">تأیید</jip-button>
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
  host: { dir: 'rtl' },
})
export class PurchaseOrdersComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly toast = inject(ToastService);

  readonly statusVariant = (status: string): StatusVariant => purchaseOrderStatusVariant(status);

  readonly columns: TableColumn[] = [
    { key: 'code', label: 'کد' }, { key: 'supplier', label: 'تأمین‌کننده' },
    { key: 'amountLabel', label: 'مبلغ' }, { key: 'status', label: 'وضعیت' },
    { key: 'dateLabel', label: 'تاریخ' }, { key: 'actions', label: 'عملیات' },
  ];
  readonly lineColumns: TableColumn[] = [
    { key: 'description', label: 'شرح' }, { key: 'orderedLabel', label: 'سفارش' },
    { key: 'receivedLabel', label: 'دریافت‌شده' }, { key: 'remainingLabel', label: 'باقی‌مانده' },
    { key: 'returnedLabel', label: 'مرجوعی' },
  ];
  readonly changeColumns: TableColumn[] = [
    { key: 'id', label: 'شناسه' }, { key: 'status', label: 'وضعیت' },
    { key: 'reason', label: 'دلیل' }, { key: 'actions', label: 'عملیات' },
  ];

  readonly digits = faDigits;
  readonly formatQty = faFormatQty;
  readonly money = faMoney;
  readonly dateLabel = faDateLabel;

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
  readonly nextStatus = signal('');
  readonly transitionReason = signal('');
  readonly receiptLine = signal('');
  readonly receiptQty = signal('');
  readonly receiptPrice = signal('');
  readonly returnReceiptId = signal('');
  readonly returnLine = signal('');
  readonly returnQty = signal('');
  readonly returnPrice = signal('');

  readonly rows = computed<PurchaseRow[]>(() =>
    this.items().map((o) => ({
      id: o.id, code: o.code, supplier: o.supplierOrganizationId,
      amountLabel: this.orderAmountLabel(o), statusLabel: this.statusLabel(o.status),
      statusVariant: purchaseOrderStatusVariant(o.status), dateLabel: this.dateLabel(o.createdAt),
    })),
  );
  readonly draftTotal = computed(() => sumLinesLabel(this.lines()));
  readonly transitionOptions = computed(() => {
    const d = this.detail();
    return d === null ? [] : nextOptionsFor(d.status, ORDER_ALLOWED_NEXT, PURCHASE_ORDER_STATUS_LABEL);
  });
  readonly needsReason = computed(() => this.nextStatus() === 'rejected' || this.nextStatus() === 'cancelled');

  readonly lineRows = computed<PurchaseLineRow[]>(() => {
    const order = this.detail();
    if (order === null) return [];
    const receipts = order.receipts ?? [];
    const hasReceipts = receipts.length > 0;
    return order.lines.map((line) => {
      const key = this.lineKey(line);
      const orderedNum = Number(line.quantity);
      const ordered = Number.isFinite(orderedNum) ? orderedNum : 0;
      let received = 0;
      let returned = 0;
      if (hasReceipts) {
        const keys = [line.id, line.lineId, line.skuId].filter((k): k is string => typeof k === 'string' && k.length > 0);
        for (const r of receipts) {
          if (!keys.includes(r.lineId)) continue;
          const qty = Number(r.quantity);
          if (!Number.isFinite(qty)) continue;
          const isReturn = r.sourceReceiptId !== null && r.sourceReceiptId !== undefined && r.sourceReceiptId.length > 0;
          if (isReturn) returned += qty;
          else received += qty;
        }
      } else if (order.lines.length === 1) {
        const rq = Number(order.receivedQuantity ?? 0);
        const rt = Number(order.returnedQuantity ?? 0);
        if (Number.isFinite(rq)) received = rq;
        if (Number.isFinite(rt)) returned = rt;
      }
      const remaining = Math.max(0, ordered - received);
      const description = line.skuId && line.skuId !== key ? `${line.skuId} (${key})` : key;
      return {
        key, description, orderedLabel: this.formatQty(line.quantity),
        receivedLabel: this.formatQty(String(received)), remainingLabel: this.formatQty(String(remaining)),
        returnedLabel: this.formatQty(String(returned)), remaining,
      };
    });
  });
  readonly remainingSummary = computed(() => {
    const rows = this.lineRows();
    if (rows.length === 0) return '—';
    return `${this.formatQty(String(rows.reduce((sum, r) => sum + r.remaining, 0)))} قلم`;
  });

  ngOnInit(): void { void this.refresh(); }

  statusLabel(status: string): string { return PURCHASE_ORDER_STATUS_LABEL[status] ?? status; }

  lineKey(l: PurchaseOrderLine): string {
    if (typeof l.id === 'string' && l.id.length > 0) return l.id;
    if (typeof l.lineId === 'string' && l.lineId.length > 0) return l.lineId;
    return l.skuId;
  }

  orderAmountLabel(order: PurchaseOrder): string {
    if (order.totalRial !== undefined && order.totalRial.length > 0) return this.money(order.totalRial);
    return sumLinesLabel(order.lines);
  }

  scrollToForm(): void {
    if (typeof document !== 'undefined') {
      const form = document.getElementById('po-form');
      if (form !== null) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listPurchaseOrders());
    } catch {
      this.error.set('خطا در دریافت سفارش‌ها. لطفاً دوباره تلاش کنید.');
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
    const sku = skuId.trim();
    const qty = quantity.trim();
    const price = unitPriceRial.trim();
    if (sku.length === 0 || qty.length === 0 || price.length === 0) return;
    this.lines.update((prev) => prev.concat([{ skuId: sku, quantity: qty, unitPriceRial: price }]));
  }

  removeLine(index: number): void { this.lines.update((prev) => prev.filter((_, i) => i !== index)); }

  async create(): Promise<void> {
    const code = this.code().trim();
    const supplier = this.supplierOrganizationId().trim();
    if (code.length === 0 || supplier.length === 0 || this.lines().length === 0) {
      this.error.set('کد، تأمین‌کننده و دست‌کم یک قلم الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      const src = this.sourceQuotationId().trim();
      await this.api.createPurchaseOrder({
        code, supplierOrganizationId: supplier,
        sourceQuotationId: src.length === 0 ? null : src, lines: this.lines(),
      });
      this.code.set('');
      this.supplierOrganizationId.set('');
      this.sourceQuotationId.set('');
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

  closeDetail(): void {
    this.detail.set(null);
    this.changes.set([]);
  }

  async select(id: string): Promise<void> {
    if (this.detail()?.id === id) {
      this.closeDetail();
      return;
    }
    this.error.set(null);
    try {
      const order = await this.api.getPurchaseOrder(id);
      this.detail.set(order);
      this.initNextStatus(order);
      const all = await this.api.listChangeRequests();
      this.changes.set(all.filter((c) => c.purchaseOrderId === id));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای جزئیات');
    }
  }

  private initNextStatus(order: PurchaseOrder): void {
    const opts = nextOptionsFor(order.status, ORDER_ALLOWED_NEXT, PURCHASE_ORDER_STATUS_LABEL);
    this.nextStatus.set(opts.length > 0 ? opts[0].value : '');
    this.transitionReason.set('');
  }

  setNextStatus(value: string): void {
    this.nextStatus.set(value);
    if (value !== 'rejected' && value !== 'cancelled') this.transitionReason.set('');
  }

  askSubmit(id: string): void {
    this.error.set(null);
    this.pendingOp.set({
      kind: 'submit', title: 'ارسال سفارش', message: 'این سفارش برای تأمین‌کننده ارسال شود؟',
      confirmText: 'ارسال', danger: false, id,
    });
  }

  askTransition(to: string): void {
    const d = this.detail();
    if (d === null || to.trim().length === 0) return;
    if (to === 'rejected' || to === 'cancelled') {
      const reason = this.transitionReason().trim();
      if (reason.length === 0) { this.error.set('دلیل رد یا لغو الزامی است.'); return; }
      this.error.set(null);
      const label = PURCHASE_ORDER_STATUS_LABEL[to] ?? to;
      this.pendingOp.set({
        kind: 'transition', title: 'تغییر وضعیت سفارش',
        message: 'وضعیت سفارش به «' + label + '» تغییر کند؟ این عمل قطعی است.',
        confirmText: 'تأیید', danger: true, to, reason,
      });
      return;
    }
    void this.guarded((api) => api.transitionPurchaseOrder(d.id, to), true, 'وضعیت سفارش تغییر کرد.');
  }

  askReceipt(lineId: string, quantity: string, unitPriceRial: string): void {
    const d = this.detail();
    if (d === null) return;
    const line = lineId.trim();
    const qty = quantity.trim();
    const price = unitPriceRial.trim();
    if (line.length === 0 || qty.length === 0 || price.length === 0) {
      this.error.set('شناسه قلم، مقدار دریافت و قیمت واحد الزامی‌اند.');
      return;
    }
    this.error.set(null);
    this.pendingOp.set({
      kind: 'receipt', title: 'ثبت دریافت', message: 'دریافت این قلم ثبت شود؟ موجودی افزایش می‌یابد.',
      confirmText: 'ثبت دریافت', danger: false,
      receiptArgs: { lineId: line, quantity: qty, unitPriceRial: price },
    });
  }

  askReturn(): void {
    const d = this.detail();
    if (d === null) return;
    const receiptId = this.returnReceiptId().trim();
    const line = this.returnLine().trim();
    const qty = this.returnQty().trim();
    const price = this.returnPrice().trim();
    if (receiptId.length === 0 || line.length === 0 || qty.length === 0 || price.length === 0) {
      this.error.set('شناسه رسید، شناسه قلم، مقدار مرجوعی و قیمت واحد الزامی‌اند.');
      return;
    }
    this.error.set(null);
    this.pendingOp.set({
      kind: 'return', title: 'ثبت مرجوعی', message: 'مرجوعی این قلم ثبت شود؟',
      confirmText: 'ثبت مرجوعی', danger: true,
      returnArgs: { receiptId, lineId: line, quantity: qty, unitPriceRial: price },
    });
  }

  askDecide(id: string, approve: boolean): void {
    this.error.set(null);
    this.pendingOp.set({
      kind: 'decide', title: approve ? 'تأیید تغییر' : 'رد تغییر',
      message: approve ? 'این درخواست تغییر تأیید شود؟' : 'این درخواست تغییر رد شود؟',
      confirmText: approve ? 'تأیید' : 'رد', danger: !approve, id, approve,
    });
  }

  async doPending(): Promise<void> {
    const op = this.pendingOp();
    const d = this.detail();
    if (op === null || this.confirmBusy()) return;
    this.confirmBusy.set(true);
    try {
      if (op.kind === 'submit' && op.id !== undefined) {
        await this.guarded((api) => api.submitPurchaseOrder(op.id as string), true, 'سفارش با موفقیت ارسال شد.');
      } else if (op.kind === 'transition' && d !== null && op.to !== undefined) {
        const to = op.to;
        const reason = op.reason ?? null;
        await this.guarded((api) => api.transitionPurchaseOrder(d.id, to, reason), true, 'وضعیت سفارش تغییر کرد.');
      } else if (op.kind === 'receipt' && d !== null && op.receiptArgs !== undefined) {
        const a = op.receiptArgs;
        await this.guarded((api) => api.recordReceipt(d.id, a), true, 'دریافت ثبت شد.');
      } else if (op.kind === 'return' && d !== null && op.returnArgs !== undefined) {
        const a = op.returnArgs;
        await this.guarded((api) => api.recordReturn(d.id, a), true, 'مرجوعی ثبت شد.');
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

  async decideChange(id: string, approve: boolean): Promise<void> {
    this.error.set(null);
    try {
      await this.api.decideChangeRequest(id, approve);
      this.toast.success(approve ? 'تغییر تأیید شد.' : 'تغییر رد شد.');
      const d = this.detail();
      if (d !== null) {
        const order = await this.api.getPurchaseOrder(d.id);
        this.detail.set(order);
        this.initNextStatus(order);
        const all = await this.api.listChangeRequests();
        this.changes.set(all.filter((c) => c.purchaseOrderId === d.id));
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
        this.initNextStatus(updated);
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