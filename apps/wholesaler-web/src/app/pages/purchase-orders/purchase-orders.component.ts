import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { ChangeRequest, PurchaseOrder, PurchaseOrderLine, QuotationLine } from '../../core/wholesaler-api.service';
import { ConfirmDialogComponent, ToastService } from '@jip/design-system-angular';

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
  imports: [ConfirmDialogComponent],
  template: `
  <section class="page">
    <h2>سفارش‌های خرید</h2>
    <p class="page-desc">ثبت سفارش از تأمین‌کننده، دریافت جزئی کالا و مرجوعی با محاسبه باقی‌مانده.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <h3>ثبت سفارش جدید</h3>
      <div class="form-row">
        <label>کد <input #pcode placeholder="PO-001" /></label>
        <label>سازمان تأمین‌کننده <input #psup placeholder="org-supplier" /></label>
        <label>پیش‌فاکتور مبنا (اختیاری) <input #psrc placeholder="quotation id" /></label>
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
      <button type="button" class="btn-primary" [disabled]="creating()" (click)="create(pcode.value, psup.value, psrc.value)">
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
          <thead><tr><th>کد</th><th>تأمین‌کننده</th><th>وضعیت</th><th>اقلام</th><th>اقدام</th></tr></thead>
          <tbody>
            @for (o of items(); track o.id) {
              <tr>
                <td>{{ o.code }}</td>
                <td>{{ o.supplierOrganizationId }}</td>
                <td>{{ o.status }}</td>
                <td>{{ o.lines.length }}</td>
                <td class="actions">
                  <button type="button" class="btn-outline" (click)="select(o.id)">جزئیات</button>
                  @if (o.status === 'draft') {
                    <button type="button" class="btn-link" (click)="askSubmit(o.id)">ارسال</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </div>
    @if (detail() !== null) {
      <div class="card">
        <h3>جزئیات سفارش {{ detail()?.code }}</h3>
        <p class="muted">وضعیت: {{ detail()?.status }} — شناسه: <span class="mono">{{ detail()?.id }}</span></p>
        <div class="form-row">
          <label>تغییر وضعیت
            <select #st>
              <option value="accepted">پذیرش</option>
              <option value="in_progress">در جریان</option>
              <option value="fulfilled">تحقق‌یافته</option>
              <option value="closed">بسته</option>
              <option value="rejected">رد</option>
              <option value="cancelled">لغو</option>
            </select>
          </label>
          <button type="button" class="btn-outline" (click)="askTransition(st.value)">اعمال وضعیت</button>
        </div>
        <h4>ثبت دریافت جزئی</h4>
        <div class="form-row">
          <label>شناسه قلم <input #rline placeholder="line id" /></label>
          <label>مقدار <input #rqty placeholder="4" inputmode="decimal" /></label>
          <label>قیمت واحد (ریال) <input #rprice placeholder="100000" inputmode="numeric" /></label>
          <button type="button" class="btn-outline" (click)="askReceipt(rline.value, rqty.value, rprice.value)">ثبت دریافت</button>
        </div>
        <h4>ثبت مرجوعی</h4>
        <div class="form-row">
          <label>شناسه رسید <input #rtid placeholder="receipt id" /></label>
          <label>شناسه قلم <input #rtline placeholder="line id" /></label>
          <label>مقدار <input #rtqty placeholder="1" inputmode="decimal" /></label>
          <label>قیمت واحد (ریال) <input #rtprice placeholder="100000" inputmode="numeric" /></label>
          <button type="button" class="btn-outline" (click)="askReturn(rtid.value, rtline.value, rtqty.value, rtprice.value)">ثبت مرجوعی</button>
        </div>
        <h4>اقلام سفارش</h4>
        <ul class="lines">
          @for (l of (detail()?.lines ?? []); track lineKey(l)) {
            <li><span class="mono">{{ lineKey(l) }}</span> — {{ l.skuId }} × {{ l.quantity }}</li>
          }
        </ul>
        <h4>درخواست‌های تغییر</h4>
        @if (changes().length === 0) {
          <p class="muted">درخواست بازی وجود ندارد.</p>
        } @else {
          <table class="tbl">
            <thead><tr><th>شناسه</th><th>وضعیت</th><th>دلیل</th><th>اقدام</th></tr></thead>
            <tbody>
              @for (c of changes(); track c.id) {
                <tr>
                  <td class="mono">{{ c.id }}</td>
                  <td>{{ c.status }}</td>
                  <td>{{ c.reason }}</td>
                  <td class="actions">
                    @if (c.status === 'pending') {
                      <button type="button" class="btn-outline" (click)="askDecide(c.id, true)">تأیید</button>
                      <button type="button" class="btn-link" (click)="askDecide(c.id, false)">رد</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        }
      </div>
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
.actions { display: flex; gap: 0.4rem; }
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
.lines { margin: 0; padding-inline-start: 1.2rem; }
h4 { margin: 0.4rem 0 0; }
  `,
  host: { dir: 'rtl' },
})
export class PurchaseOrdersComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly toast = inject(ToastService);

  readonly items = signal<PurchaseOrder[]>([]);
  readonly lines = signal<QuotationLine[]>([]);
  readonly detail = signal<PurchaseOrder | null>(null);
  readonly changes = signal<ChangeRequest[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingOp = signal<PendingOp | null>(null);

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
