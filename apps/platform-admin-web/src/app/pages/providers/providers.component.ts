import { Component, inject, signal } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, SelectComponent } from '@jip/design-system-angular';
import type { OnInit } from '@angular/core';
import { PlatformApiService } from '../../core/platform-api.service';
import type { ProviderRecordView } from '../../core/platform-api.service';

/** وضعیت ارائه‌دهندگان (پیامک/پرداخت/مالیات/نرخ) + بررسی و اجرای مجدد outbox. */
@Component({
  selector: 'app-providers',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SelectComponent, SpinnerComponent, TableComponent, TableCellDirective],
  template: `
  <section class="page"><jip-page-header title="ارائه‌دهندگان"></jip-page-header>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}@if (notice() !== null) {<jip-alert variant="success" [message]="notice() ?? ''"></jip-alert>}<jip-card><div class="form-row"><jip-button variant="secondary" (clicked)='refresh()'>به‌روزرسانی</jip-button><jip-button variant="secondary" (clicked)='replay()'>اجرای مجدد outbox</jip-button></div></jip-card><jip-card>@if (loading()) {<div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>} @else if (providers().length === 0) {
        <jip-empty-state title="رکوردی یافت نشد."></jip-empty-state>} @else {<jip-table [columns]="columns" [rows]="providers()">
  <ng-template jipCell="kind" let-p><span class="mono">{{ p.kind }}</span></ng-template>
  <ng-template jipCell="latency" let-p>{{ p.latencyMs ?? '—' }}</ng-template>
  <ng-template jipCell="message" let-p>{{ p.message ?? '—' }}</ng-template>
  <ng-template jipCell="actions" let-p><div class="form-row">
    <jip-select label="وضعیت ارائه‌دهنده" [name]="'st' + p.kind" [options]="statusOptions" [value]="rowStatus(p.kind)" (valueChange)="setRowStatus(p.kind, $event)"></jip-select>
    <jip-button variant="secondary" (clicked)="setStatus(p.kind, rowStatus(p.kind))">ثبت</jip-button>
    <jip-button variant="secondary" (clicked)="check(p.kind)">بررسی</jip-button>
  </div></ng-template>
</jip-table>}</jip-card></section>
  `,
  host: { dir: 'rtl' },
})
export class ProvidersComponent implements OnInit {
  private readonly api = inject(PlatformApiService);

  readonly columns: TableColumn[] = [
    { key: 'kind', label: 'نوع' },
    { key: 'status', label: 'وضعیت' },
    { key: 'mode', label: 'حالت' },
    { key: 'latency', label: 'تاخیر' },
    { key: 'message', label: 'پیام' },
    { key: 'actions', label: '' },
  ];
  readonly providers = signal<ProviderRecordView[]>([]);
  readonly rowStatuses = signal<Record<string, string>>({});
  readonly statusOptions = [
    { value: 'up', label: 'up' },
    { value: 'degraded', label: 'degraded' },
    { value: 'down', label: 'down' },
    { value: 'unknown', label: 'unknown' },
  ];
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  ngOnInit(): void {
    void this.refresh();
  }

  rowStatus(kind: string): string {
    return this.rowStatuses()[kind] ?? 'up';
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