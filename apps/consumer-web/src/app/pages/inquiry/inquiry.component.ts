import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  CheckboxComponent,
  ConfirmDialogComponent,
  EmptyStateComponent,
  FormRowComponent,
  InputComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  StackComponent,
  TableCellDirective,
  TableComponent,
  TextareaComponent,
} from '@jip/design-system-angular';
import { ToastService } from '@jip/design-system-angular';
import { formatDateJalali } from '@jip/formatting';
import { ConsumerSessionService } from '../../core/consumer-session.service';
import { DiscoveryApiService } from '../../core/discovery-api.service';
import type { InquiryView } from '../../core/discovery-api.service';

type StatusVariant = 'success' | 'warning' | 'danger' | 'info';

type InquiryRow = {
  id: string;
  sellerOrganizationId: string;
  statusLabel: string;
  statusVariant: StatusVariant;
  createdAtLabel: string;
};

const INQUIRY_STATUS: Record<string, { label: string; variant: StatusVariant }> = {
  new: { label: 'در انتظار پاسخ', variant: 'warning' },
  answered: { label: 'پاسخ داده‌شده', variant: 'success' },
  closed: { label: 'بسته‌شده', variant: 'info' },
};

/** ثبت استعلام مصرف‌کننده + صندوق فروشنده (پاسخ/بستن با SLA). */
@Component({
  selector: 'app-inquiry',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    CheckboxComponent,
    ConfirmDialogComponent,
    EmptyStateComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    StackComponent,
    TableCellDirective,
    TableComponent,
    TextareaComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <jip-page-header [level]="1" title="استعلام‌ها" subtitle="ثبت استعلام از فروشندگان و پیگیری پاسخ‌ها"></jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
      }
      @if (notice() !== null) {
        <jip-alert variant="success" [message]="notice() ?? ''"></jip-alert>
      }

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">ثبت استعلام جدید</h2>
          <p class="muted">فروشنده و صندوق مورد نظر را انتخاب کنید.</p>
        </div>
        <jip-stack direction="column" spacing="3">
          <jip-form-row>
            <jip-input
              label="شناسه فروشنده"
              name="inquiry-seller"
              placeholder="org-..."
              [value]="sellerOrg()"
              (valueChange)="sellerOrg.set($event)"
            ></jip-input>
            <jip-input
              label="راه تماس"
              name="inquiry-contact"
              placeholder="شماره تماس"
              [value]="contact()"
              (valueChange)="contact.set($event)"
            ></jip-input>
          </jip-form-row>
          <jip-textarea label="متن استعلام"
            name="inquiry-message"
            placeholder="توضیح درخواست، مثلاً استعلام وزن ۵ گرم"
            [rows]="3"
            [value]="message()"
            (valueChange)="message.set($event)"
          ></jip-textarea>
          <jip-checkbox
            label="با تماس فروشنده موافقم"
            name="inquiry-consent"
            [checked]="consent()"
            (checkedChange)="consent.set($event)"
          ></jip-checkbox>
          <div class="actions">
            <jip-button variant="primary" [disabled]="sending()" (clicked)="submit()">
              {{ sending() ? 'در حال ثبت…' : 'ثبت استعلام' }}
            </jip-button>
          </div>
        </jip-stack>
      </jip-card>

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">استعلام‌های ثبت‌شده</h2>
          <jip-button variant="secondary" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
        </div>
        <jip-form-row>
          <jip-input
            label="شناسه سازمان فروشنده"
            name="inquiry-org"
            placeholder="org-..."
            [value]="orgId()"
            (valueChange)="onOrg($event)"
          ></jip-input>
          <jip-checkbox
            label="فقط overdue"
            name="inquiry-overdue"
            [checked]="overdueOnly()"
            (checkedChange)="overdueOnly.set($event)"
          ></jip-checkbox>
        </jip-form-row>

        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری استعلام‌ها…"></jip-loading-state>
        } @else if (items().length === 0) {
          <jip-empty-state title="استعلامی ثبت نشده است." description="از فرم بالا اولین استعلام خود را ثبت کنید."></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()">
            <ng-template jipCell="number" let-r><span class="mono">{{ r.id }}</span></ng-template>
            <ng-template jipCell="seller" let-r><span class="mono">{{ r.sellerOrganizationId }}</span></ng-template>
            <ng-template jipCell="status" let-r><jip-badge [variant]="r.statusVariant" [label]="r.statusLabel"></jip-badge></ng-template>
            <ng-template jipCell="createdAt" let-r>{{ r.createdAtLabel }}</ng-template>
            <ng-template jipCell="actions" let-r>
              <jip-button variant="secondary" size="sm" (clicked)="toggleDetails(r.id)">
                {{ selectedId() === r.id ? 'بستن' : 'مشاهده' }}
              </jip-button>
            </ng-template>
          </jip-table>
        }
      </jip-card>

      @if (selectedInquiry(); as t) {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">جزئیات استعلام {{ t.id }}</h2>
            <jip-button variant="ghost" size="sm" (clicked)="selectedId.set(null)">بستن جزئیات</jip-button>
          </div>
          <dl class="details">
            <div class="row">
              <dt>متن استعلام</dt>
              <dd>{{ t.message }}</dd>
            </div>
            <div class="row">
              <dt>راه تماس</dt>
              <dd class="mono">{{ t.contact }}</dd>
            </div>
            <div class="row">
              <dt>پاسخ</dt>
              <dd>{{ t.answerMessage ?? '—' }}</dd>
            </div>
            <div class="row">
              <dt>مهلت</dt>
              <dd>{{ formatDue(t.dueAt) }}</dd>
            </div>
          </dl>
          <jip-stack direction="column" spacing="3">
            <jip-form-row>
              <jip-input
                label="متن پاسخ"
                [name]="'inquiry-answer-' + t.id"
                placeholder="متن پاسخ"
                [value]="answerDraft(t.id)"
                (valueChange)="setAnswerDraft(t.id, $event)"
              ></jip-input>
              <jip-button variant="secondary" (clicked)="answer(t.id, answerDraft(t.id))">ثبت پاسخ</jip-button>
              <jip-button variant="danger" (clicked)="pendingClose.set(t.id)">بستن استعلام</jip-button>
            </jip-form-row>
          </jip-stack>
        </jip-card>
      }
    </section>

    <jip-confirm-dialog
      [open]="pendingClose() !== null"
      title="بستن استعلام"
      message="این استعلام بسته شود؟"
      confirmText="بستن"
      cancelText="انصراف"
      [danger]="true"
      [loading]="confirmBusy()"
      (confirm)="doClose()"
      (cancel)="pendingClose.set(null)"
    ></jip-confirm-dialog>
  `,
  host: { dir: 'rtl' },
})
export class InquiryComponent implements OnInit {
  private readonly api = inject(DiscoveryApiService);
  private readonly toast = inject(ToastService);
  private readonly session = inject(ConsumerSessionService);

  readonly sellerOrg = signal('');
  readonly message = signal('');
  readonly contact = signal('');
  readonly consent = signal(false);
  readonly sending = signal(false);
  readonly confirmBusy = signal(false);
  readonly pendingClose = signal<string | null>(null);
  readonly selectedId = signal<string | null>(null);
  readonly answerDrafts = signal<Record<string, string>>({});

  readonly columns: TableColumn[] = [
    { key: 'number', label: 'شماره' },
    { key: 'seller', label: 'فروشنده' },
    { key: 'status', label: 'وضعیت' },
    { key: 'createdAt', label: 'تاریخ ثبت' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly items = signal<InquiryView[]>([]);
  readonly loading = signal(false);
  readonly overdueOnly = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly rows = computed<InquiryRow[]>(() =>
    this.items().map((inquiry) => this.toRow(inquiry)),
  );

  readonly selectedInquiry = computed(() => {
    const id = this.selectedId();
    if (id === null) return null;
    return this.items().find((inquiry) => inquiry.id === id) ?? null;
  });

  answerDraft(id: string): string {
    return this.answerDrafts()[id] ?? '';
  }

  setAnswerDraft(id: string, value: string): void {
    this.answerDrafts.update((prev) => ({ ...prev, [id]: value }));
  }

  toggleDetails(id: string): void {
    this.selectedId.update((current) => (current === id ? null : id));
  }

  orgId(): string {
    return this.session.organizationId();
  }

  onOrg(value: string): void {
    this.session.setOrganizationId(value);
  }

  formatDue(dueAt: string): string {
    return formatDateJalali(dueAt);
  }

  ngOnInit(): void {
    void this.refresh();
  }

  async submit(): Promise<void> {
    if (this.sellerOrg().trim().length === 0) {
      this.error.set('شناسه فروشنده الزامی است.');
      return;
    }
    if (this.message().trim().length < 2) {
      this.error.set('متن استعلام باید حداقل ۲ نویسه باشد.');
      return;
    }
    if (this.contact().trim().length < 2) {
      this.error.set('راه تماس الزامی است.');
      return;
    }
    if (this.consent() === false) {
      this.error.set('ثبت استعلام نیازمند موافقت با تماس است.');
      return;
    }
    this.sending.set(true);
    this.error.set(null);
    try {
      await this.api.createInquiry({
        sellerOrganizationId: this.sellerOrg().trim(),
        message: this.message().trim(),
        contact: this.contact().trim(),
        consentGiven: true,
      });
      this.notice.set('استعلام با موفقیت ثبت شد.');
      this.toast.success('استعلام با موفقیت ثبت شد.');
      this.message.set('');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت استعلام';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.sending.set(false);
    }
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listSellerInquiries(this.overdueOnly()));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطا در دریافت استعلام‌ها. لطفاً دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  async answer(id: string, text: string): Promise<void> {
    if (text.trim().length < 2) {
      this.error.set('متن پاسخ باید حداقل ۲ نویسه باشد.');
      return;
    }
    this.error.set(null);
    try {
      await this.api.answerInquiry(id, text.trim());
      this.notice.set('پاسخ ثبت شد.');
      this.toast.success('پاسخ ثبت شد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت پاسخ';
      this.error.set(message);
      this.toast.error(message);
    }
  }

  async doClose(): Promise<void> {
    const id = this.pendingClose();
    if (id === null || this.confirmBusy()) {
      return;
    }
    this.confirmBusy.set(true);
    this.error.set(null);
    try {
      await this.api.closeInquiry(id);
      this.notice.set('استعلام بسته شد.');
      this.toast.success('استعلام بسته شد.');
      this.pendingClose.set(null);
      if (this.selectedId() === id) {
        this.selectedId.set(null);
      }
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای بستن';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.confirmBusy.set(false);
    }
  }

  private toRow(inquiry: InquiryView): InquiryRow {
    const meta = INQUIRY_STATUS[inquiry.status] ?? { label: inquiry.status, variant: 'info' as StatusVariant };
    return {
      id: inquiry.id,
      sellerOrganizationId: inquiry.sellerOrganizationId,
      statusLabel: meta.label,
      statusVariant: meta.variant,
      createdAtLabel: formatDateJalali(inquiry.createdAt),
    };
  }
}
