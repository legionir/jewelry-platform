import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ConfirmDialogComponent,
  EmptyStateComponent,
  FormRowComponent,
  InputComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  SelectComponent,
  TableCellDirective,
  TableComponent,
  ToastService,
} from '@jip/design-system-angular';
import { formatDateJalali, formatRial, toPersianDigits } from '@jip/formatting';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { Quotation, QuotationLine, Rfq } from '../../core/wholesaler-api.service';
import {
  QUOTATION_STATUS_LABEL,
  quotationStatusVariant,
} from '../status-labels';
import type { StatusVariant } from '../status-labels';

type QuotationRow = {
  id: string;
  code: string;
  rfqCode: string;
  amountLabel: string;
  status: string;
  statusLabel: string;
  statusVariant: StatusVariant;
  validUntilLabel: string;
};

type QuotationLineRow = {
  skuId: string;
  quantityLabel: string;
  priceLabel: string;
  totalLabel: string;
};

/** صفحه پیش‌فاکتورها: صدور برای RFQ و پذیرش/رد. پذیرش، سفارش خرید می‌سازد. */
@Component({
  selector: 'app-quotations',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    SelectComponent,
    TableCellDirective,
    TableComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <jip-page-header
        [level]="1"
        title="پیش‌فاکتورها"
        subtitle="صدور پیش‌فاکتور برای درخواست خرید و پذیرش/رد آن‌ها."
      >
        <jip-button variant="primary" (clicked)="scrollToForm()">صدور پیش‌فاکتور</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert
          variant="danger"
          [message]="error() ?? ''"
          actionLabel="تلاش مجدد"
          (action)="refresh()"
        ></jip-alert>
      }

      <jip-card padding="lg" id="quotation-form">
        <div class="section-head">
          <h2 class="section-title">صدور پیش‌فاکتور برای RFQ</h2>
          <span class="muted">{{ digits(lines().length) }} قلم</span>
        </div>
        <jip-form-row>
          <jip-select
            label="درخواست خرید"
            name="rfqId"
            placeholder="انتخاب درخواست"
            [options]="rfqOptions()"
            [value]="rfqId()"
            (valueChange)="rfqId.set($event)"
          ></jip-select>
          <jip-input label="کد پیش‌فاکتور" name="quotationCode" placeholder="QT-001" [value]="quotationCode()" (valueChange)="quotationCode.set($event)"></jip-input>
          <jip-input label="مدت اعتبار (روز)" name="validityDays" placeholder="30" inputmode="numeric" [value]="validityDays()" (valueChange)="validityDays.set($event)"></jip-input>
        </jip-form-row>
        <div class="section-head">
          <h3 class="section-title">اقلام پیش‌فاکتور</h3>
        </div>
        <jip-form-row>
          <jip-input label="شناسه کالا (SKU)" name="qSku" placeholder="sku-1" [value]="lineSku()" (valueChange)="lineSku.set($event)"></jip-input>
          <jip-input label="تعداد" name="qQty" placeholder="10" inputmode="decimal" [value]="lineQty()" (valueChange)="lineQty.set($event)"></jip-input>
          <jip-input label="قیمت واحد (ریال)" name="qPrice" placeholder="100000" inputmode="numeric" [value]="linePrice()" (valueChange)="linePrice.set($event)"></jip-input>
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
          <jip-input label="مبلغ کل (ریال)" name="quotationTotal" [readonly]="true" [value]="draftTotal()"></jip-input>
        </jip-form-row>
        <jip-button variant="primary" [disabled]="issuing()" (clicked)="issue()">
          {{ issuing() ? 'در حال صدور…' : 'صدور' }}
        </jip-button>
      </jip-card>

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">فهرست پیش‌فاکتورها</h2>
          <jip-button variant="secondary" size="sm" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
        </div>
        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری پیش‌فاکتورها…"></jip-loading-state>
        } @else if (items().length === 0) {
          <jip-empty-state
            title="پیش‌فاکتوری ثبت نشده است."
            description="از فرم بالا اولین پیش‌فاکتور را صادر کنید."
            actionLabel="صدور پیش‌فاکتور"
            (action)="scrollToForm()"
          ></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()" emptyMessage="پیش‌فاکتوری ثبت نشده است.">
            <ng-template jipCell="code" let-q><span class="mono">{{ q.code }}</span></ng-template>
            <ng-template jipCell="rfqCode" let-q><span class="mono">{{ q.rfqCode }}</span></ng-template>
            <ng-template jipCell="status" let-q>
              <jip-badge [variant]="q.statusVariant" [label]="q.statusLabel"></jip-badge>
            </ng-template>
            <ng-template jipCell="actions" let-q>
              <div class="actions">
                @if (q.status === 'issued') {
                  <jip-button variant="secondary" size="sm" (clicked)="pendingDecision.set({ id: q.id, approve: true })">پذیرش</jip-button>
                  <jip-button variant="ghost" size="sm" (clicked)="pendingDecision.set({ id: q.id, approve: false })">رد</jip-button>
                }
                <jip-button variant="ghost" size="sm" (clicked)="toggleDetails(q.id)">
                  {{ selectedId() === q.id ? 'بستن' : 'مشاهده' }}
                </jip-button>
              </div>
            </ng-template>
          </jip-table>
        }
      </jip-card>

      @if (selectedQuotation(); as q) {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">جزئیات پیش‌فاکتور <span class="mono">{{ q.code }}</span></h2>
            <jip-button variant="ghost" size="sm" (clicked)="selectedId.set(null)">بستن جزئیات</jip-button>
          </div>
          <dl class="details">
            <div class="row"><dt>شماره</dt><dd class="mono">{{ q.code }}</dd></div>
            <div class="row"><dt>درخواست</dt><dd class="mono">{{ rfqLabel(q.rfqId) }}</dd></div>
            <div class="row"><dt>مبلغ</dt><dd>{{ totalFor(q) }}</dd></div>
            <div class="row"><dt>وضعیت</dt><dd><jip-badge [variant]="statusVariant(q.status)" [label]="statusLabel(q.status)"></jip-badge></dd></div>
            <div class="row"><dt>اعتبار تا</dt><dd>{{ dateLabel(q.validUntil) }}</dd></div>
            <div class="row"><dt>تاریخ ثبت</dt><dd>{{ dateLabel(q.createdAt) }}</dd></div>
            @if (q.terms) {
              <div class="row"><dt>شرایط</dt><dd>{{ q.terms }}</dd></div>
            }
          </dl>
          <div class="section-head"><h3 class="section-title">اقلام پیش‌فاکتور</h3></div>
          <jip-table [columns]="lineColumns" [rows]="lineRows()" emptyMessage="قلمی ثبت نشده است.">
            <ng-template jipCell="skuId" let-l><span class="mono">{{ l.skuId }}</span></ng-template>
          </jip-table>
        </jip-card>
      }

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

  readonly statusVariant = (status: string): StatusVariant => quotationStatusVariant(status);

  readonly columns: TableColumn[] = [
    { key: 'code', label: 'شماره' },
    { key: 'rfqCode', label: 'درخواست' },
    { key: 'amountLabel', label: 'مبلغ' },
    { key: 'status', label: 'وضعیت' },
    { key: 'validUntilLabel', label: 'اعتبار تا' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly lineColumns: TableColumn[] = [
    { key: 'skuId', label: 'SKU' },
    { key: 'quantityLabel', label: 'تعداد' },
    { key: 'priceLabel', label: 'قیمت واحد' },
    { key: 'totalLabel', label: 'جمع' },
  ];

  readonly items = signal<Quotation[]>([]);
  readonly rfqs = signal<Rfq[]>([]);
  readonly lines = signal<QuotationLine[]>([]);
  readonly loading = signal(false);
  readonly issuing = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingDecision = signal<{ id: string; approve: boolean } | null>(null);
  readonly selectedId = signal<string | null>(null);
  readonly rfqId = signal('');
  readonly quotationCode = signal('');
  readonly validityDays = signal('30');
  readonly lineSku = signal('');
  readonly lineQty = signal('');
  readonly linePrice = signal('');

  readonly rfqOptions = computed(() => {
    const opts = this.rfqs().map((r) => ({ value: r.id, label: r.code }));
    return opts.length > 0 ? opts : [{ value: '', label: 'درخواستی موجود نیست' }];
  });

  readonly rows = computed<QuotationRow[]>(() =>
    this.items().map((q) => ({
      id: q.id,
      code: q.code,
      rfqCode: this.rfqLabel(q.rfqId),
      amountLabel: this.totalFor(q),
      status: q.status,
      statusLabel: this.statusLabel(q.status),
      statusVariant: quotationStatusVariant(q.status),
      validUntilLabel: this.dateLabel(q.validUntil),
    })),
  );

  readonly draftTotal = computed(() => this.sumLinesLabel(this.lines()));

  readonly selectedQuotation = computed(
    () => this.items().find((q) => q.id === this.selectedId()) ?? null,
  );

  readonly lineRows = computed<QuotationLineRow[]>(() => {
    const q = this.selectedQuotation();
    if (q === null) return [];
    return (q.lines ?? []).map((l) => ({
      skuId: l.skuId,
      quantityLabel: this.formatQty(l.quantity),
      priceLabel: this.money(l.unitPriceRial),
      totalLabel: this.money(l.totalRial ?? this.lineTotal(l)),
    }));
  });

  ngOnInit(): void {
    void this.refresh();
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
      // فهرست RFQ فقط برای فرم صدور است؛ خطا را نادیده می‌گیریم.
    }
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listQuotations());
    } catch {
      this.error.set('خطا در دریافت پیش‌فاکتورها. لطفاً دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  statusLabel(status: string): string {
    return QUOTATION_STATUS_LABEL[status] ?? status;
  }

  digits(value: number | string): string {
    return toPersianDigits(String(value));
  }

  formatQty(raw: string): string {
    const n = Number(raw);
    if (!Number.isFinite(n)) return toPersianDigits(raw);
    return toPersianDigits(String(Math.round(n * 1000) / 1000));
  }

  money(raw: string | number | undefined): string {
    if (raw === undefined) return '—';
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(n)) return typeof raw === 'string' && raw.length > 0 ? raw : '—';
    try {
      return formatRial(n);
    } catch {
      return toPersianDigits(String(raw));
    }
  }

  lineTotal(l: QuotationLine): number {
    const qty = Number(l.quantity);
    const unit = Number(l.unitPriceRial);
    if (!Number.isFinite(qty) || !Number.isFinite(unit)) return NaN;
    return qty * unit;
  }

  sumLinesLabel(lines: QuotationLine[]): string {
    if (lines.length === 0) return '—';
    let total = 0;
    let hasValue = false;
    for (const l of lines) {
      const value = l.totalRial !== undefined && l.totalRial.length > 0
        ? Number(l.totalRial)
        : this.lineTotal(l);
      if (Number.isFinite(value)) {
        total += value;
        hasValue = true;
      }
    }
    return hasValue ? this.money(total) : '—';
  }

  totalFor(q: Quotation): string {
    if (q.totalRial !== undefined && q.totalRial.length > 0) return this.money(q.totalRial);
    return this.sumLinesLabel(q.lines ?? []);
  }

  rfqLabel(rfqId: string): string {
    if (rfqId.length === 0) return '—';
    const rfq = this.rfqs().find((r) => r.id === rfqId);
    return rfq?.code ?? this.shortId(rfqId);
  }

  shortId(id: string): string {
    return '#' + id.slice(0, 8);
  }

  dateLabel(raw: string | null | undefined): string {
    if (raw === null || raw === undefined || raw.length === 0) return '—';
    try {
      return formatDateJalali(raw);
    } catch {
      return raw;
    }
  }

  scrollToForm(): void {
    if (typeof document !== 'undefined') {
      const form = document.getElementById('quotation-form');
      if (form !== null) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  toggleDetails(id: string): void {
    this.selectedId.update((current) => (current === id ? null : id));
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

  removeLine(index: number): void {
    this.lines.update((prev) => prev.filter((_, i) => i !== index));
  }

  private validUntilIso(): string | null {
    const days = Number(this.validityDays().trim());
    if (!Number.isFinite(days) || days <= 0) return null;
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  }

  async issue(): Promise<void> {
    const rfqId = this.rfqId().trim();
    const code = this.quotationCode().trim();
    if (rfqId.length === 0 || code.length === 0 || this.lines().length === 0) {
      this.error.set('درخواست خرید، کد و دست‌کم یک قلم قیمت‌دار الزامی‌اند.');
      return;
    }
    const validUntil = this.validUntilIso();
    if (validUntil === null) {
      this.error.set('مدت اعتبار باید عددی بزرگ‌تر از صفر باشد.');
      return;
    }
    this.issuing.set(true);
    this.error.set(null);
    try {
      await this.api.issueQuotation(rfqId, { code, validUntil, lines: this.lines() });
      this.quotationCode.set('');
      this.lines.set([]);
      this.toast.success('پیش‌فاکتور با موفقیت صادر شد.');
      await this.refresh();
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
    if (decision === null || this.confirmBusy()) return;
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
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : decision.approve ? 'خطای پذیرش' : 'خطای رد';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.confirmBusy.set(false);
    }
  }
}