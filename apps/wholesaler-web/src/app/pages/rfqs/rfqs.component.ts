import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  ConfirmDialogComponent,
  DialogComponent,
  EmptyStateComponent,
  FormRowComponent,
  InputComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  TableCellDirective,
  TableComponent,
  ToastService,
} from '@jip/design-system-angular';
import { formatDateJalali, toPersianDigits } from '@jip/formatting';
import { WholesalerApiService } from '../../core/wholesaler-api.service';
import type { Rfq, RfqLine } from '../../core/wholesaler-api.service';
import { RFQ_STATUS_LABEL, rfqStatusVariant } from '../status-labels';
import type { StatusVariant } from '../status-labels';

type RfqRow = {
  id: string;
  code: string;
  source: string;
  linesCount: string;
  status: string;
  statusLabel: string;
  statusVariant: StatusVariant;
  dateLabel: string;
};

/** صفحه درخواست‌های خرید (RFQ) بنکدار: ثبت، ارسال، لغو و پیگیری وضعیت. */
@Component({
  selector: 'app-rfqs',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    ConfirmDialogComponent,
    DialogComponent,
    EmptyStateComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    TableCellDirective,
    TableComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <jip-page-header
        [level]="1"
        title="درخواست‌های خرید (RFQ)"
        subtitle="ثبت درخواست خرید از تأمین‌کننده و پیگیری وضعیت ارسال/لغو."
      >
        <jip-button variant="primary" (clicked)="scrollToForm()">ثبت درخواست جدید</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert
          variant="danger"
          [message]="error() ?? ''"
          actionLabel="تلاش مجدد"
          (action)="refresh()"
        ></jip-alert>
      }

      <jip-card padding="lg" id="rfq-form">
        <div class="section-head">
          <h2 class="section-title">ثبت درخواست جدید</h2>
          <span class="muted">{{ digits(lines().length) }} قلم</span>
        </div>
        <jip-form-row>
          <jip-input label="کد درخواست" name="rfqCode" placeholder="RFQ-001" [value]="code()" (valueChange)="code.set($event)"></jip-input>
          <jip-input label="سازمان منبع" name="rfqSource" placeholder="org-supplier" [value]="sourceOrganizationId()" (valueChange)="sourceOrganizationId.set($event)"></jip-input>
        </jip-form-row>
        <div class="section-head">
          <h3 class="section-title">اقلام درخواست</h3>
        </div>
        <jip-form-row>
          <jip-input label="شناسه کالا (SKU)" name="rfqSku" placeholder="sku-1" [value]="lineSku()" (valueChange)="lineSku.set($event)"></jip-input>
          <jip-input label="تعداد" name="rfqQty" placeholder="10" inputmode="decimal" [value]="lineQty()" (valueChange)="lineQty.set($event)"></jip-input>
          <jip-button variant="secondary" (clicked)="addLineDraft()">افزودن قلم</jip-button>
        </jip-form-row>
        @if (lines().length > 0) {
          <ul class="lines">
            @for (l of lines(); track $index) {
              <li>
                <span class="mono">{{ l.skuId }}</span> — تعداد: {{ formatQty(l.quantity) }}
                <jip-button variant="ghost" size="sm" (clicked)="removeLine($index)">حذف</jip-button>
              </li>
            }
          </ul>
        }
        <jip-button variant="primary" [disabled]="creating()" (clicked)="create()">
          {{ creating() ? 'در حال ثبت…' : 'ثبت درخواست' }}
        </jip-button>
      </jip-card>

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">فهرست درخواست‌ها</h2>
          <jip-button variant="secondary" size="sm" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
        </div>
        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری درخواست‌ها…"></jip-loading-state>
        } @else if (items().length === 0) {
          <jip-empty-state
            title="درخواستی ثبت نشده است."
            description="از فرم بالا اولین درخواست خرید را ثبت کنید."
            actionLabel="ثبت درخواست جدید"
            (action)="scrollToForm()"
          ></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()" emptyMessage="درخواستی ثبت نشده است.">
            <ng-template jipCell="code" let-r><span class="mono">{{ r.code }}</span></ng-template>
            <ng-template jipCell="status" let-r>
              <jip-badge [variant]="r.statusVariant" [label]="r.statusLabel"></jip-badge>
            </ng-template>
            <ng-template jipCell="actions" let-r>
              <div class="actions">
                @if (r.status === 'draft') {
                  <jip-button variant="secondary" size="sm" (clicked)="pendingSubmit.set(r.id)">ارسال</jip-button>
                }
                @if (r.status === 'draft' || r.status === 'submitted') {
                  <jip-button variant="ghost" size="sm" (clicked)="openCancel(r.id)">لغو</jip-button>
                }
                <jip-button variant="ghost" size="sm" (clicked)="toggleDetails(r.id)">
                  {{ selectedId() === r.id ? 'بستن' : 'مشاهده' }}
                </jip-button>
              </div>
            </ng-template>
          </jip-table>
        }
      </jip-card>

      @if (selectedRfq(); as rfq) {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">جزئیات درخواست <span class="mono">{{ rfq.code }}</span></h2>
            <jip-button variant="ghost" size="sm" (clicked)="selectedId.set(null)">بستن جزئیات</jip-button>
          </div>
          <dl class="details">
            <div class="row"><dt>کد</dt><dd class="mono">{{ rfq.code }}</dd></div>
            <div class="row"><dt>سازمان منبع</dt><dd>{{ rfq.sourceOrganizationId }}</dd></div>
            <div class="row"><dt>وضعیت</dt><dd><jip-badge [variant]="statusVariant(rfq.status)" [label]="statusLabel(rfq.status)"></jip-badge></dd></div>
            <div class="row"><dt>تعداد اقلام</dt><dd>{{ digits(rfq.lines.length) }}</dd></div>
            <div class="row"><dt>تاریخ ثبت</dt><dd>{{ dateLabel(rfq.createdAt) }}</dd></div>
            @if (rfq.cancelReason) {
              <div class="row"><dt>دلیل لغو</dt><dd>{{ rfq.cancelReason }}</dd></div>
            }
          </dl>
          <div class="section-head"><h3 class="section-title">اقلام درخواست</h3></div>
          <ul class="lines">
            @for (l of rfq.lines; track $index) {
              <li><span class="mono">{{ l.skuId }}</span> — تعداد: {{ formatQty(l.quantity) }}</li>
            }
          </ul>
        </jip-card>
      }

      <jip-confirm-dialog
        [open]="pendingSubmit() !== null"
        title="ارسال درخواست"
        message="این درخواست برای تأمین‌کننده ارسال شود؟"
        confirmText="ارسال"
        cancelText="انصراف"
        [danger]="false"
        [loading]="confirmBusy()"
        (confirm)="doSubmit()"
        (cancel)="pendingSubmit.set(null)"
      ></jip-confirm-dialog>

      <jip-dialog dir="rtl" title="لغو درخواست" [open]="cancelOpen()" (close)="cancelOpen.set(false)">
        <div class="modal-grid">
          <jip-input label="دلیل لغو" name="cancelReason" placeholder="انصراف از خرید" [value]="cancelReason()" (valueChange)="cancelReason.set($event)"></jip-input>
        </div>
        <div class="modal-actions">
          <jip-button variant="secondary" (clicked)="cancelOpen.set(false)">انصراف</jip-button>
          <jip-button variant="danger" [disabled]="cancelling()" (clicked)="doCancel()">
            {{ cancelling() ? 'در حال لغو…' : 'تأیید لغو' }}
          </jip-button>
        </div>
      </jip-dialog>
    </section>
  `,
  host: { dir: 'rtl' },
})
export class RfqsComponent implements OnInit {
  private readonly api = inject(WholesalerApiService);
  private readonly toast = inject(ToastService);

  readonly statusVariant = (status: string): StatusVariant => rfqStatusVariant(status);

  readonly columns: TableColumn[] = [
    { key: 'code', label: 'کد' },
    { key: 'source', label: 'سازمان منبع' },
    { key: 'linesCount', label: 'تعداد اقلام' },
    { key: 'status', label: 'وضعیت' },
    { key: 'dateLabel', label: 'تاریخ' },
    { key: 'actions', label: 'عملیات' },
  ];

  readonly items = signal<Rfq[]>([]);
  readonly lines = signal<RfqLine[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly confirmBusy = signal(false);
  readonly error = signal<string | null>(null);
  readonly pendingSubmit = signal<string | null>(null);
  readonly cancelOpen = signal(false);
  readonly cancelId = signal<string | null>(null);
  readonly cancelReason = signal('انصراف از خرید');
  readonly cancelling = signal(false);
  readonly selectedId = signal<string | null>(null);
  readonly code = signal('');
  readonly sourceOrganizationId = signal('');
  readonly lineSku = signal('');
  readonly lineQty = signal('');

  readonly rows = computed<RfqRow[]>(() =>
    this.items().map((r) => ({
      id: r.id,
      code: r.code,
      source: r.sourceOrganizationId,
      linesCount: this.digits(r.lines?.length ?? 0),
      status: r.status,
      statusLabel: this.statusLabel(r.status),
      statusVariant: rfqStatusVariant(r.status),
      dateLabel: this.dateLabel(r.createdAt),
    })),
  );

  readonly selectedRfq = computed(
    () => this.items().find((r) => r.id === this.selectedId()) ?? null,
  );

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listRfqs());
    } catch {
      this.error.set('خطا در دریافت درخواست‌ها. لطفاً دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  statusLabel(status: string): string {
    return RFQ_STATUS_LABEL[status] ?? status;
  }

  digits(value: number | string): string {
    return toPersianDigits(String(value));
  }

  formatQty(raw: string): string {
    const n = Number(raw);
    if (!Number.isFinite(n)) return toPersianDigits(raw);
    return toPersianDigits(String(Math.round(n * 1000) / 1000));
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
      const form = document.getElementById('rfq-form');
      if (form !== null) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  toggleDetails(id: string): void {
    this.selectedId.update((current) => (current === id ? null : id));
  }

  addLineDraft(): void {
    this.addLine(this.lineSku(), this.lineQty());
    this.lineSku.set('');
    this.lineQty.set('');
  }

  addLine(skuId: string, quantity: string): void {
    const sku = skuId.trim();
    const qty = quantity.trim();
    if (sku.length === 0 || qty.length === 0) return;
    this.lines.update((prev) => prev.concat([{ skuId: sku, quantity: qty }]));
  }

  removeLine(index: number): void {
    this.lines.update((prev) => prev.filter((_, i) => i !== index));
  }

  async create(): Promise<void> {
    const code = this.code().trim();
    const source = this.sourceOrganizationId().trim();
    if (code.length === 0 || source.length === 0) {
      this.error.set('کد درخواست و سازمان منبع الزامی‌اند.');
      return;
    }
    if (this.lines().length === 0) {
      this.error.set('دست‌کم یک قلم کالا اضافه کنید.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createRfq({ code, sourceOrganizationId: source, lines: this.lines() });
      this.code.set('');
      this.sourceOrganizationId.set('');
      this.lines.set([]);
      this.toast.success('درخواست با موفقیت ثبت شد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }

  async doSubmit(): Promise<void> {
    const id = this.pendingSubmit();
    if (id === null || this.confirmBusy()) return;
    this.confirmBusy.set(true);
    this.error.set(null);
    try {
      await this.api.submitRfq(id);
      this.toast.success('درخواست با موفقیت ارسال شد.');
      this.pendingSubmit.set(null);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ارسال';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.confirmBusy.set(false);
    }
  }

  openCancel(id: string): void {
    this.error.set(null);
    this.cancelId.set(id);
    this.cancelReason.set('انصراف از خرید');
    this.cancelOpen.set(true);
  }

  async doCancel(): Promise<void> {
    const id = this.cancelId();
    const reason = this.cancelReason().trim();
    if (id === null || this.cancelling()) return;
    if (reason.length === 0) {
      this.error.set('دلیل لغو الزامی است.');
      return;
    }
    this.cancelling.set(true);
    this.error.set(null);
    try {
      await this.api.cancelRfq(id, reason);
      this.toast.success('درخواست لغو شد.');
      this.cancelOpen.set(false);
      this.cancelId.set(null);
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای لغو';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.cancelling.set(false);
    }
  }
}