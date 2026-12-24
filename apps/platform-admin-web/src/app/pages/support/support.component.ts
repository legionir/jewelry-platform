import { Component, inject, signal } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective } from '@jip/design-system-angular';
import type { OnInit } from '@angular/core';
import { PlatformApiService } from '../../core/platform-api.service';
import type { SupportTicketView } from '../../core/platform-api.service';

/** تیکت‌های پشتیبانی سازمان جاری: یادداشت و رفع. */
@Component({
  selector: 'app-support',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective],
  template: `
  <section class="page"><jip-page-header title="پشتیبانی"></jip-page-header>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}@if (notice() !== null) {<jip-alert variant="success" [message]="notice() ?? ''"></jip-alert>}<jip-card><h3>تیکت‌های سازمان جاری</h3><jip-button variant="secondary" (clicked)='refresh()'>به‌روزرسانی</jip-button>@if (loading()) {<div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>} @else if (tickets().length === 0) {
        <jip-empty-state title="تیکتی یافت نشد."></jip-empty-state>} @else {<jip-table [columns]="columns" [rows]="tickets()">
  <ng-template jipCell="actions" let-t><div class="form-row">
    <input placeholder="یادداشت" #noteInput aria-label="یادداشت" />
    <jip-button variant="secondary" (clicked)="note(t.id, noteInput.value)">یادداشت</jip-button>
    <input placeholder="متن رفع" #res aria-label="متن رفع" />
    <jip-button variant="secondary" (clicked)="resolve(t.id, res.value)">رفع</jip-button>
  </div></ng-template>
</jip-table>}</jip-card></section>
  `,
  host: { dir: 'rtl' },
})
export class SupportComponent implements OnInit {
  private readonly api = inject(PlatformApiService);

  readonly columns: TableColumn[] = [
    { key: 'subject', label: 'موضوع' },
    { key: 'priority', label: 'اولویت' },
    { key: 'status', label: 'وضعیت' },
    { key: 'actions', label: '' },
  ];
  readonly tickets = signal<SupportTicketView[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.tickets.set(await this.api.listTickets());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async note(id: string, text: string): Promise<void> {
    if (text.trim().length < 2) {
      this.error.set('متن یادداشت باید حداقل ۲ نویسه باشد.');
      return;
    }
    this.error.set(null);
    try {
      await this.api.noteTicket(id, text.trim());
      this.notice.set('یادداشت ثبت شد.');
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای ثبت یادداشت');
    }
  }

  async resolve(id: string, text: string): Promise<void> {
    if (text.trim().length < 5) {
      this.error.set('متن رفع باید حداقل ۵ نویسه باشد.');
      return;
    }
    this.error.set(null);
    try {
      await this.api.resolveTicket(id, text.trim());
      this.notice.set('تیکت رفع شد.');
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای رفع تیکت');
    }
  }
}