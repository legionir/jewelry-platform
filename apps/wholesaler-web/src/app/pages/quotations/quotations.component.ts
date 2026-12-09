import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { formatMoneyPair } from '@jip/formatting';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { Quotation, QuotationLine, Rfq } from '../../core/wholesaler-api.service';
import { ConfirmDialogComponent, ToastService } from '@jip/design-system-angular';

/**
 * صفحه پیش‌فاکتورها (پذیرش/رد + صدور برای RFQ).
 * پذیرش پیش‌فاکتور، سفارش خرید را در backend می‌سازد (دو طرفه).
 */
@Component({
  selector: 'app-quotations',
  standalone: true,
  imports: [ConfirmDialogComponent],
  template: `
  <section class="page">
    <h2>پیش‌فاکتورها</h2>
    <p class="page-desc">صدور پیش‌فاکتور برای درخواست خرید و پذیرش/رد آن‌ها.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <h3>صدور پیش‌فاکتور برای RFQ</h3>
      <div class="form-row">
        <label>RFQ
          <select #rfqSel>
            @for (r of rfqs(); track r.id) {
              <option [value]="r.id">{{ r.code }} ({{ r.status }})</option>
            }
          </select>
        </label>
        <label>کد پیش‌فاکتور <input #qcode placeholder="Q-001" /></label>
      </div>
      <div class="form-row">
        <label>SKU <input #qsku placeholder="sku-1" /></label>
        <label>مقدار <input #qqty placeholder="10" inputmode="decimal" /></label>
        <label>قیمت واحد (ریال) <input #qprice placeholder="100000" inputmode="numeric" /></label>
        <button type="button" class="btn-outline" (click)="addLine(qsku.value, qqty.value, qprice.value); qsku.value=''; qqty.value=''; qprice.value=''">افزودن قلم</button>
      </div>
      @if (lines().length > 0) {
        <ul class="lines">
          @for (l of lines(); track l.skuId) {
            <li>{{ l.skuId }} — {{ l.quantity }} × {{ formatPrice(l.unitPriceRial) }}
              <button type="button" class="btn-link" (click)="removeLine(l.skuId)">حذف</button>
            </li>
          }
        </ul>
      }
      <button type="button" class="btn-primary" [disabled]="issuing()" (click)="issue(rfqSel.value, qcode.value)">
        {{ issuing() ? 'در حال صدور…' : 'صدور پیش‌فاکتور' }}
      </button>
    </div>
    <div class="card">
      <h3>فهرست پیش‌فاکتورها</h3>
      <div class="form-row">
        <label>پالایش با RFQ <input #fq placeholder="rfq id (خالی = همه)" /></label>
        <button type="button" class="btn-outline" (click)="refresh(fq.value)">به‌روزرسانی</button>
      </div>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (items().length === 0) {
        <p class="muted">پیش‌فاکتوری یافت نشد.</p>
      } @else {
        <table class="tbl">
          <thead><tr><th>کد</th><th>RFQ</th><th>وضعیت</th><th>اقلام</th><th>اقدام</th></tr></thead>
          <tbody>
            @for (q of items(); track q.id) {
              <tr>
                <td>{{ q.code }}</td>
                <td class="mono">{{ q.rfqId }}</td>
                <td>{{ q.status }}</td>
                <td>{{ q.lines.length }}</td>
                <td class="actions">
                  @if (q.status === 'issued' || q.status === 'draft') {
                    <button type="button" class="btn-outline" (click)="pendingDecision.set({ id: q.id, approve: true })">پذیرش</button>
                    <button type="button" class="btn-link" (click)="pendingDecision.set({ id: q.id, approve: false })">رد</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </div>
    <jip-confirm-dialog
      [open]="pendingDecision() !== null"
      [title]="pendingDecision()?.approve ? 'پذیرش پیش‌فاکتور' : 'رد پیش‌فاکتور'"
      [message]="pendingDecision()?.approve ? 'این پیش‌فاکتور پذیرفته شود؟ پذیرش، سفارش خرید می‌سازد.' : 'این پیش‌فاکتور رد شود؟'"
      [confirmText]="pendingDecision()?.approve ? 'پذیرش' : 'رد'"
      cancelText="انصراف"
      [danger]="!(pendingDecision()?.approve ?? true)"
      [loading]="confirmBusy()"
      (confirm)="doDecision()"
      (cancel)="pendingDecision.set(null)"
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
  `,
  host: { dir: 'rtl' },
})
export class QuotationsComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly toast = inject(ToastService);

  readonly items = signal<Quotation[]>([]);
  readonly rfqs = signal<Rfq[]>([]);
  readonly lines = signal<QuotationLine[]>([]);

  formatPrice(unitPriceRial: string): string {
    return formatMoneyPair(unitPriceRial).toman;
  }
  readonly loading = signal(false);
  readonly issuing = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingDecision = signal<{ id: string; approve: boolean } | null>(null);

  ngOnInit(): void {
    void this.refresh('');
    void this.loadRfqs();
  }

  async loadRfqs(): Promise<void> {
    try {
      this.rfqs.set(await this.api.listRfqs());
    } catch {
      // فهرست RFQ برای فرم صدور است؛ خطا را نادیده می‌گیریم
    }
  }

  async refresh(rfqId: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const id = rfqId.trim();
      this.items.set(await this.api.listQuotations(id.length === 0 ? undefined : id));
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

  async issue(rfqId: string, code: string): Promise<void> {
    if (rfqId.length === 0 || code.trim().length === 0 || this.lines().length === 0) {
      this.error.set('RFQ، کد و دست‌کم یک قلم قیمت‌دار الزامی‌اند.');
      return;
    }
    this.issuing.set(true);
    this.error.set(null);
    try {
      await this.api.issueQuotation(rfqId, { code: code.trim(), lines: this.lines() });
      this.lines.set([]);
      this.toast.success('پیش‌فاکتور با موفقیت صادر شد.');
      await this.refresh('');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای صدور';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.issuing.set(false);
    }
  }

  async doDecision(): Promise<void> {
    const decision = this.pendingDecision();
    if (decision === null || this.confirmBusy()) {
      return;
    }
    this.confirmBusy.set(true);
    this.error.set(null);
    try {
      if (decision.approve) {
        await this.api.acceptQuotation(decision.id);
        this.toast.success('پیش‌فاکتور پذیرفته شد؛ سفارش خرید ساخته شد.');
      } else {
        await this.api.rejectQuotation(decision.id);
        this.toast.success('پیش‌فاکتور رد شد.');
      }
      this.pendingDecision.set(null);
      await this.refresh('');
    } catch (err) {
      const message = err instanceof Error ? err.message : decision.approve ? 'خطای پذیرش' : 'خطای رد';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.confirmBusy.set(false);
    }
  }
}
