import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { ConsumerSessionService } from '../../core/consumer-session.service';
import { formatDateJalali } from '@jip/formatting';
import { DiscoveryApiService } from '../../core/discovery-api.service';
import type { InquiryView } from '../../core/discovery-api.service';
import { ConfirmDialogComponent, ToastService } from '@jip/design-system-angular';

/** ثبت استعلام مصرف‌کننده + صندوق فروشنده (پاسخ/بستن با SLA). */
@Component({
  selector: 'app-inquiry',
  standalone: true,
  imports: [ConfirmDialogComponent],
  template: '<section class=\'page\'><h2>استعلام</h2>' + '@if (error() !== null) {<div class=\'alert-error\' role=\'alert\'>{{ error() }}</div>}' + '@if (notice() !== null) {<div class=\'alert-ok\'>{{ notice() }}</div>}' + '<div class=\'card\'><h3>ثبت استعلام جدید</h3><div class=\'form-row\'><label>شناسه فروشنده<input placeholder=\'org-...\' [value]=\'sellerOrg()\' (input)=\'sellerOrg.set($any($event.target).value)\' /></label><label>راه تماس<input placeholder=\'شماره تماس\' [value]=\'contact()\' (input)=\'contact.set($any($event.target).value)\' /></label></div><label>متن استعلام<textarea rows=\'3\' [value]=\'message()\' (input)=\'message.set($any($event.target).value)\'></textarea></label><label><input type=\'checkbox\' [checked]=\'consent()\' (change)=\'consent.set($any($event.target).checked)\' /> با تماس فروشنده موافقم</label><button type=\'button\' class=\'btn-primary\' [disabled]=\'sending()\' (click)=\'submit()\'>{{ sending() ? \'در حال ثبت…\' : \'ثبت استعلام\' }}</button></div>' + '<div class=\'card\'><h3>صندوق فروشنده</h3><div class=\'form-row\'><label>شناسه سازمان فروشنده<input [value]=\'orgId()\' (input)=\'onOrg($any($event.target).value)\' /></label><label><input type=\'checkbox\' [checked]=\'overdueOnly()\' (change)=\'overdueOnly.set($any($event.target).checked)\' /> فقط overdue</label><button type=\'button\' class=\'btn-outline\' (click)=\'refresh()\'>به‌روزرسانی</button></div>' + '@if (loading()) {<p class=\'muted\'>در حال بارگذاری…</p>} @else if (items().length === 0) {<p class=\'muted\'>استعلامی ثبت نشده است.</p>} @else {<table class=\'tbl\'><thead><tr><th>وضعیت</th><th>متن</th><th>تماس</th><th>پاسخ</th><th>مهلت</th><th></th></tr></thead><tbody>@for (t of items(); track t.id) {<tr><td>{{ t.status }}</td><td>{{ t.message }}</td><td class=\'mono\'>{{ t.contact }}</td><td>{{ t.answerMessage ?? \'—\' }}</td><td>{{ formatDue(t.dueAt) }}</td><td><div class=\'form-row\'><input placeholder=\'متن پاسخ\' #ans /><button type=\'button\' class=\'btn-outline\' (click)=\'answer(t.id, ans.value)\'>پاسخ</button><button type=\'button\' class=\'btn-outline\' (click)=\'pendingClose.set(t.id)\'>بستن</button></div></td></tr>}</tbody></table>}</div></section>' + '<jip-confirm-dialog [open]="pendingClose() !== null" title="بستن استعلام" message="این استعلام بسته شود؟" confirmText="بستن" cancelText="انصراف" [danger]="true" [loading]="confirmBusy()" (confirm)="doClose()" (cancel)="pendingClose.set(null)"></jip-confirm-dialog>',
  styles: [' .page { display: grid; gap: 0.75rem; padding: 0.5rem 0; } .muted { color: #777; } .card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; } .form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; } label { display: grid; gap: 0.2rem; font-size: 0.85rem; } input, textarea { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; } .btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; } .btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; } .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; } .tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; } .mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; } .alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; } .alert-ok { background: #eef7ec; border: 1px solid #9cc49a; color: #1d5c1d; border-radius: 6px; padding: 0.6rem; } '],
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