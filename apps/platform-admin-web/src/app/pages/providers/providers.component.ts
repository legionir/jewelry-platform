import { Component, inject, signal } from '@angular/core';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent } from '@jip/design-system-angular';
import type { OnInit } from '@angular/core';
import { PlatformApiService } from '../../core/platform-api.service';
import type { ProviderRecordView } from '../../core/platform-api.service';

/** وضعیت ارائه‌دهندگان (پیامک/پرداخت/مالیات/نرخ) + بررسی و اجرای مجدد outbox. */
@Component({
  selector: 'app-providers',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent],
  template: `
  <section class="page"><jip-page-header title="ارائه‌دهندگان"></jip-page-header>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}@if (notice() !== null) {<jip-alert variant="success" [message]="notice() ?? ''"></jip-alert>}<jip-card><div class="form-row"><jip-button variant="secondary" (clicked)='refresh()'>به‌روزرسانی</jip-button><jip-button variant="secondary" (clicked)='replay()'>اجرای مجدد outbox</jip-button></div></jip-card><jip-card>@if (loading()) {<div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>} @else if (providers().length === 0) {
        <jip-empty-state title="رکوردی یافت نشد."></jip-empty-state>} @else {<table class="tbl"><thead><tr><th>نوع</th><th>وضعیت</th><th>حالت</th><th>تاخیر</th><th>پیام</th><th></th></tr></thead><tbody>@for (p of providers(); track p.kind) {<tr><td class="mono">{{ p.kind }}</td><td>{{ p.status }}</td><td>{{ p.mode }}</td><td>{{ p.latencyMs ?? '—' }}</td><td>{{ p.message ?? '—' }}</td><td><div class="form-row"><select #st><option value='up'>up</option><option value='degraded'>degraded</option><option value='down'>down</option><option value='unknown'>unknown</option></select><jip-button variant="secondary" (clicked)='setStatus(p.kind, st.value)'>ثبت</jip-button><jip-button variant="secondary" (clicked)='check(p.kind)'>بررسی</jip-button></div></td></tr>}</tbody></table>}</jip-card></section>
  `,
  host: { dir: 'rtl' },
})
export class ProvidersComponent implements OnInit {
  private readonly api = inject(PlatformApiService);

  readonly providers = signal<ProviderRecordView[]>([]);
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