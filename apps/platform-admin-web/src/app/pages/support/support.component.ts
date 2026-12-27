import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  FormRowComponent,
  InputComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { formatDateJalali } from '@jip/formatting';
import { PlatformApiService } from '../../core/platform-api.service';
import type { SupportTicketView } from '../../core/platform-api.service';
import { ticketPriority, ticketStatus } from '../status-labels';

/** تیکت‌های پشتیبانی سازمان جاری: یادداشت و رفع. */
@Component({
  selector: 'app-support',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    TableCellDirective,
    TableComponent,
  ],
  template: `
    <section class="page">
      <jip-page-header title="تیکت‌های پشتیبانی" subtitle="پیگیری تیکت‌های سازمان‌ها، ثبت یادداشت و بستن تیکت"></jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
      }
      @if (notice() !== null) {
        <jip-alert variant="success" [message]="notice() ?? ''"></jip-alert>
      }

      <jip-card padding="md">
        <div class="actions">
          <h3 class="section-title">تیکت‌های سازمان جاری</h3>
          <jip-button variant="secondary" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
        </div>
        @if (loading()) {
          <jip-loading-state></jip-loading-state>
        } @else if (tickets().length === 0) {
          <jip-empty-state title="تیکتی یافت نشد." description="تیکتی برای سازمان جاری ثبت نشده است."></jip-empty-state>
        } @else {
          <jip-table caption="فهرست تیکت‌های پشتیبانی" [columns]="columns" [rows]="tickets()" emptyMessage="تیکتی یافت نشد">
            <ng-template jipCell="subject" let-t>
              <div>
                <strong>{{ t.subject }}</strong>
                <div class="muted">{{ t.message }}</div>
              </div>
            </ng-template>
            <ng-template jipCell="priority" let-t>
              <jip-badge [variant]="priority(t.priority).tone" [label]="priority(t.priority).label"></jip-badge>
            </ng-template>
            <ng-template jipCell="status" let-t>
              <jip-badge [variant]="status(t.status).tone" [label]="status(t.status).label"></jip-badge>
            </ng-template>
            <ng-template jipCell="createdAt" let-t>{{ formatAt(t.createdAt) }}</ng-template>
            <ng-template jipCell="actions" let-t>
              <jip-form-row>
                <jip-input label="یادداشت" [name]="'note' + t.id" placeholder="یادداشت" [value]="noteDraft(t.id)" (valueChange)="setNoteDraft(t.id, $event)"></jip-input>
                <jip-button variant="secondary" (clicked)="note(t.id, noteDraft(t.id))">یادداشت</jip-button>
                <jip-input label="متن رفع" [name]="'res' + t.id" placeholder="متن رفع" [value]="resolveDraft(t.id)" (valueChange)="setResolveDraft(t.id, $event)"></jip-input>
                <jip-button variant="secondary" (clicked)="resolve(t.id, resolveDraft(t.id))">رفع</jip-button>
              </jip-form-row>
            </ng-template>
          </jip-table>
        }
      </jip-card>
    </section>
  `,
  host: { dir: 'rtl' },
})
export class SupportComponent implements OnInit {
  private readonly api = inject(PlatformApiService);

  readonly columns: TableColumn[] = [
    { key: 'subject', label: 'موضوع' },
    { key: 'priority', label: 'اولویت' },
    { key: 'status', label: 'وضعیت' },
    { key: 'createdAt', label: 'تاریخ' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly tickets = signal<SupportTicketView[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly noteDrafts = signal<Record<string, string>>({});
  readonly resolveDrafts = signal<Record<string, string>>({});

  ngOnInit(): void {
    void this.refresh();
  }

  status(status: string) {
    return ticketStatus(status);
  }

  priority(priority: string) {
    return ticketPriority(priority);
  }

  formatAt(at: string): string {
    return formatDateJalali(at);
  }

  noteDraft(id: string): string {
    return this.noteDrafts()[id] ?? '';
  }

  setNoteDraft(id: string, value: string): void {
    this.noteDrafts.update((prev) => ({ ...prev, [id]: value }));
  }

  resolveDraft(id: string): string {
    return this.resolveDrafts()[id] ?? '';
  }

  setResolveDraft(id: string, value: string): void {
    this.resolveDrafts.update((prev) => ({ ...prev, [id]: value }));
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
