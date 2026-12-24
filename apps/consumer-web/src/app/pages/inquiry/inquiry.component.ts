import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { ConsumerSessionService } from '../../core/consumer-session.service';
import { formatDateJalali } from '@jip/formatting';
import { DiscoveryApiService } from '../../core/discovery-api.service';
import type { InquiryView } from '../../core/discovery-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { PageHeaderComponent, AlertComponent, ButtonComponent, CardComponent, CheckboxComponent, ConfirmDialogComponent, EmptyStateComponent, InputComponent, TableComponent, TableCellDirective, TextareaComponent, ToastService, LoadingStateComponent, FormRowComponent } from '@jip/design-system-angular';

/** ثبت استعلام مصرف‌کننده + صندوق فروشنده (پاسخ/بستن با SLA). */
@Component({
  selector: 'app-inquiry',
  standalone: true,
  imports: [ AlertComponent, ButtonComponent, CardComponent, CheckboxComponent, ConfirmDialogComponent, EmptyStateComponent, InputComponent, TableComponent, TableCellDirective, TextareaComponent, LoadingStateComponent, FormRowComponent, PageHeaderComponent ],
  template: `
  <section class="page"><jip-page-header [level]="1" title="استعلام"></jip-page-header>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}@if (notice() !== null) {<jip-alert variant="success" [message]="notice() ?? ''"></jip-alert>}<jip-card><h3>ثبت استعلام جدید</h3><jip-form-row><jip-input label="شناسه فروشنده" name="inquiry-seller" placeholder="org-..." [value]="sellerOrg()" (valueChange)="sellerOrg.set($event)"></jip-input><jip-input label="راه تماس" name="inquiry-contact" placeholder="شماره تماس" [value]="contact()" (valueChange)="contact.set($event)"></jip-input></jip-form-row><jip-textarea label="متن استعلام" name="inquiry-message" [rows]="3" [value]="message()" (valueChange)="message.set($event)"></jip-textarea><jip-checkbox label="با تماس فروشنده موافقم" name="inquiry-consent" [checked]="consent()" (checkedChange)="consent.set($event)"></jip-checkbox><jip-button variant="primary" [disabled]="sending()" (clicked)="submit()">{{ sending() ? 'در حال ثبت…' : 'ثبت استعلام' }}</jip-button></jip-card><jip-card><h3>صندوق فروشنده</h3><jip-form-row><jip-input label="شناسه سازمان فروشنده" name="inquiry-org" [value]="orgId()" (valueChange)="onOrg($event)"></jip-input><jip-checkbox label="فقط overdue" name="inquiry-overdue" [checked]="overdueOnly()" (checkedChange)="overdueOnly.set($event)"></jip-checkbox><jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button></jip-form-row>@if (loading()) {<jip-loading-state></jip-loading-state>} @else if (items().length === 0) {
        <jip-empty-state title="استعلامی ثبت نشده است."></jip-empty-state>} @else {<jip-table [columns]="columns" [rows]="items()">
  <ng-template jipCell="contact" let-t><span class="mono">{{ t.contact }}</span></ng-template>
  <ng-template jipCell="answer" let-t>{{ t.answerMessage ?? '—' }}</ng-template>
  <ng-template jipCell="due" let-t>{{ formatDue(t.dueAt) }}</ng-template>
  <ng-template jipCell="actions" let-t><jip-form-row>
    <jip-input label="متن پاسخ" [name]="'inquiry-answer-' + t.id" placeholder="متن پاسخ" [value]="answerDraft(t.id)" (valueChange)="setAnswerDraft(t.id, $event)"></jip-input>
    <jip-button variant="secondary" (clicked)="answer(t.id, answerDraft(t.id))">پاسخ</jip-button>
    <jip-button variant="secondary" (clicked)="pendingClose.set(t.id)">بستن</jip-button>
  </jip-form-row></ng-template>
</jip-table>}</jip-card></section><jip-confirm-dialog [open]="pendingClose() !== null" title="بستن استعلام" message="این استعلام بسته شود؟" confirmText="بستن" cancelText="انصراف" [danger]="true" [loading]="confirmBusy()" (confirm)="doClose()" (cancel)="pendingClose.set(null)"></jip-confirm-dialog>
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
  readonly answerDrafts = signal<Record<string, string>>({});

  answerDraft(id: string): string {
    return this.answerDrafts()[id] ?? '';
  }

  setAnswerDraft(id: string, value: string): void {
    this.answerDrafts.update((prev) => ({ ...prev, [id]: value }));
  }

  readonly columns: TableColumn[] = [
    { key: 'status', label: 'وضعیت' },
    { key: 'message', label: 'متن' },
    { key: 'contact', label: 'تماس' },
    { key: 'answer', label: 'پاسخ' },
    { key: 'due', label: 'مهلت' },
    { key: 'actions', label: '' },
  ];
  readonly items = signal<InquiryView[]>([]);
  readonly loading = signal(false);
  readonly overdueOnly = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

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
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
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
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای بستن';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.confirmBusy.set(false);
    }
  }
}