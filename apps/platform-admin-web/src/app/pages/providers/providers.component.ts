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
  LoadingStateComponent,
  PageHeaderComponent,
  SelectComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { toPersianDigits } from '@jip/formatting';
import { PlatformApiService } from '../../core/platform-api.service';
import type { ProviderRecordView } from '../../core/platform-api.service';
import { providerStatus } from '../status-labels';

const KIND_LABELS: Record<string, string> = {
  sms: 'پیامک',
  payment: 'درگاه پرداخت',
  storage: 'ذخیره‌سازی ابری',
  tax: 'استعلام مالیات',
  rate: 'استعلام نرخ',
};

const STATUS_FROM_RECORD: Record<string, string> = {
  healthy: 'up',
  degraded: 'degraded',
  down: 'down',
  up: 'up',
  unknown: 'unknown',
};

/** وضعیت ارائه‌دهندگان (پیامک/پرداخت/مالیات/نرخ) + بررسی و اجرای مجدد outbox. */
@Component({
  selector: 'app-providers',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    FormRowComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    SelectComponent,
    TableCellDirective,
    TableComponent,
  ],
  template: `
    <section class="page">
      <jip-page-header title="ارائه‌دهندگان" subtitle="پایش سلامت سرویس‌های بیرونی، بررسی اتصال و اجرای مجدد outbox"></jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
      }
      @if (notice() !== null) {
        <jip-alert variant="success" [message]="notice() ?? ''"></jip-alert>
      }

      <jip-card padding="md">
        <jip-form-row>
          <jip-button variant="secondary" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
          <jip-button variant="secondary" (clicked)="replay()">اجرای مجدد outbox</jip-button>
        </jip-form-row>
      </jip-card>

      <jip-card padding="md">
        @if (loading()) {
          <jip-loading-state></jip-loading-state>
        } @else if (providers().length === 0) {
          <jip-empty-state title="رکوردی یافت نشد." description="هنوز وضعیتی برای ارائه‌دهندگان ثبت نشده است."></jip-empty-state>
        } @else {
          <jip-table caption="فهرست ارائه‌دهندگان" [columns]="columns" [rows]="providers()" emptyMessage="رکوردی یافت نشد">
            <ng-template jipCell="service" let-p>
              <div>
                <strong>{{ kindLabel(p.kind) }}</strong>
                <div class="mono muted">{{ p.kind }}</div>
              </div>
            </ng-template>
            <ng-template jipCell="status" let-p>
              <jip-badge [variant]="status(p.status).tone" [label]="status(p.status).label"></jip-badge>
            </ng-template>
            <ng-template jipCell="latency" let-p>{{ latency(p.latencyMs) }}</ng-template>
            <ng-template jipCell="message" let-p>{{ p.message ?? '—' }}</ng-template>
            <ng-template jipCell="actions" let-p>
              <jip-form-row>
                <jip-select label="وضعیت" [name]="'st' + p.kind" [options]="statusOptions" [value]="rowStatus(p.kind)" (valueChange)="setRowStatus(p.kind, $event)"></jip-select>
                <jip-button variant="secondary" (clicked)="setStatus(p.kind, rowStatus(p.kind))">ثبت</jip-button>
                <jip-button variant="secondary" (clicked)="check(p.kind)">بررسی</jip-button>
              </jip-form-row>
            </ng-template>
          </jip-table>
        }
      </jip-card>
    </section>
  `,
  host: { dir: 'rtl' },
})
export class ProvidersComponent implements OnInit {
  private readonly api = inject(PlatformApiService);

  readonly columns: TableColumn[] = [
    { key: 'service', label: 'نام / نوع سرویس' },
    { key: 'status', label: 'وضعیت' },
    { key: 'mode', label: 'حالت' },
    { key: 'latency', label: 'تاخیر' },
    { key: 'message', label: 'پیام' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly providers = signal<ProviderRecordView[]>([]);
  readonly rowStatuses = signal<Record<string, string>>({});
  readonly statusOptions = [
    { value: 'up', label: 'فعال' },
    { value: 'degraded', label: 'کاهش کیفیت' },
    { value: 'down', label: 'قطع' },
    { value: 'unknown', label: 'نامشخص' },
  ];
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  ngOnInit(): void {
    void this.refresh();
  }

  kindLabel(kind: string): string {
    return KIND_LABELS[kind] ?? kind;
  }

  status(status: string) {
    return providerStatus(status);
  }

  latency(ms: number | null): string {
    return ms === null ? '—' : toPersianDigits(String(ms)) + ' میلی‌ثانیه';
  }

  rowStatus(kind: string): string {
    const draft = this.rowStatuses()[kind];
    if (draft !== undefined) {
      return draft;
    }
    const record = this.providers().find((p) => p.kind === kind);
    if (record === undefined) {
      return 'unknown';
    }
    return STATUS_FROM_RECORD[record.status] ?? 'unknown';
  }

  setRowStatus(kind: string, status: string): void {
    this.rowStatuses.update((prev) => ({ ...prev, [kind]: status }));
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.providers.set(await this.api.listProviders());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async setStatus(kind: string, status: string): Promise<void> {
    this.error.set(null);
    try {
      await this.api.setProviderStatus(kind, status);
      this.notice.set('وضعیت ثبت شد.');
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای ثبت وضعیت');
    }
  }

  async check(kind: string): Promise<void> {
    this.error.set(null);
    try {
      await this.api.checkProvider(kind);
      this.notice.set('بررسی انجام شد.');
      await this.refresh();
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بررسی');
    }
  }

  async replay(): Promise<void> {
    this.error.set(null);
    try {
      await this.api.replayOutbox([]);
      this.notice.set('اجرای مجدد outbox انجام شد.');
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای اجرای مجدد');
    }
  }
}
