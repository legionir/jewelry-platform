import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { formatMoneyPair } from '@jip/formatting';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { Quotation, QuotationLine, Rfq } from '../../core/wholesaler-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, ToastService, TableComponent, TableCellDirective, InputComponent, SelectComponent } from '@jip/design-system-angular';

/**
 * صفحه پیش‌فاکتورها (پذیرش/رد + صدور برای RFQ).
 * پذیرش پیش‌فاکتور، سفارش خرید را در backend می‌سازد (دو طرفه).
 */
@Component({
  selector: 'app-quotations',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, ConfirmDialogComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent, SelectComponent],
  template: `
  <section class="page">
    <jip-page-header title="پیش‌فاکتورها" subtitle="صدور پیش‌فاکتور برای درخواست خرید و پذیرش/رد آن‌ها."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <h3>صدور پیش‌فاکتور برای RFQ</h3>
      <div class="form-row">
        <jip-select label="RFQ" name="rfqId" placeholder="— انتخاب —" [options]="rfqOptions()" [value]="rfqId()" (valueChange)="rfqId.set($event)"></jip-select>
        <jip-input label="کد پیش‌فاکتور" name="qcode" placeholder="Q-001" [value]="quotationCode()" (valueChange)="quotationCode.set($event)"></jip-input>
      </div>
      <div class="form-row">
        <jip-input label="SKU" name="qsku" placeholder="sku-1" [value]="lineSku()" (valueChange)="lineSku.set($event)"></jip-input>
        <jip-input label="مقدار" name="qqty" placeholder="10" inputmode="decimal" [value]="lineQty()" (valueChange)="lineQty.set($event)"></jip-input>
        <jip-input label="قیمت واحد (ریال)" name="qprice" placeholder="100000" inputmode="numeric" [value]="linePrice()" (valueChange)="linePrice.set($event)"></jip-input>
        <jip-button variant="secondary" (clicked)="addLineDraft()">افزودن قلم</jip-button>
      </div>
      @if (lines().length > 0) {
        <ul class="lines">
          @for (l of lines(); track l.skuId) {
            <li>{{ l.skuId }} — {{ l.quantity }} × {{ formatPrice(l.unitPriceRial) }}
              <jip-button variant="ghost" size="sm" (clicked)="removeLine(l.skuId)">حذف</jip-button>
            </li>
          }
        </ul>
      }
      <jip-button variant="primary" [disabled]="issuing()" (clicked)="issue(rfqId(), quotationCode())">
        {{ issuing() ? 'در حال صدور…' : 'صدور پیش‌فاکتور' }}
      </jip-button>
    </jip-card>
    <jip-card>
      <h3>فهرست پیش‌فاکتورها</h3>
      <div class="form-row">
        <jip-input label="پالایش با RFQ" name="fq" placeholder="rfq id (خالی = همه)" [value]="filterRfqId()" (valueChange)="filterRfqId.set($event)"></jip-input>
        <jip-button variant="secondary" (clicked)="refresh(filterRfqId())">به‌روزرسانی</jip-button>
      </div>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (items().length === 0) {
        <jip-empty-state title="پیش‌فاکتوری یافت نشد."></jip-empty-state>
      } @else {
        <jip-table [columns]="columns" [rows]="items()">
          <ng-template jipCell="rfq" let-q><span class="mono">{{ q.rfqId }}</span></ng-template>
          <ng-template jipCell="lines" let-q>{{ q.lines.length }}</ng-template>
          <ng-template jipCell="actions" let-q>
            <div class="actions">
              @if (q.status === 'issued' || q.status === 'draft') {
                <jip-button variant="secondary" (clicked)="pendingDecision.set({ id: q.id, approve: true })">پذیرش</jip-button>
                <jip-button variant="ghost" size="sm" (clicked)="pendingDecision.set({ id: q.id, approve: false })">رد</jip-button>
              }
            </div>
          </ng-template>
        </jip-table>
      }
    </jip-card>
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
  host: { dir: 'rtl' },
})
export class QuotationsComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [{ key: 'code', label: 'کد' }, { key: 'rfq', label: 'RFQ' }, { key: 'status', label: 'وضعیت' }, { key: 'lines', label: 'اقلام' }, { key: 'actions', label: 'اقدام' }];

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
  readonly rfqId = signal('');
  readonly quotationCode = signal('');
  readonly lineSku = signal('');
  readonly lineQty = signal('');
  readonly linePrice = signal('');
  readonly filterRfqId = signal('');
  readonly rfqOptions = computed(() =>
    this.rfqs().map((r) => ({ value: r.id, label: `${r.code} (${r.status})` })),
  );

  ngOnInit(): void {
    void this.refresh('');
    void this.loadRfqs();
  }

  async loadRfqs(): Promise<void> {
    try {
      const rfqs = await this.api.listRfqs();
      this.rfqs.set(rfqs);
      if (this.rfqId().length === 0 && rfqs.length > 0) {
        this.rfqId.set(rfqs[0].id);
      }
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
