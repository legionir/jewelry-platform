import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { PlatformApiService } from '../../core/platform-api.service';
import type { ProviderRecordView } from '../../core/platform-api.service';

/** وضعیت ارائه‌دهندگان (پیامک/پرداخت/مالیات/نرخ) + بررسی و اجرای مجدد outbox. */
@Component({
  selector: 'app-providers',
  standalone: true,
  template: '<section class=\'page\'><h2>ارائه‌دهندگان</h2>' + '@if (error() !== null) {<div class=\'alert-error\' role=\'alert\'>{{ error() }}</div>}' + '@if (notice() !== null) {<div class=\'alert-ok\'>{{ notice() }}</div>}' + '<div class=\'card\'><div class=\'form-row\'><button type=\'button\' class=\'btn-outline\' (click)=\'refresh()\'>به‌روزرسانی</button><button type=\'button\' class=\'btn-outline\' (click)=\'replay()\'>اجرای مجدد outbox</button></div></div>' + '<div class=\'card\'>@if (loading()) {<p class=\'muted\'>در حال بارگذاری…</p>} @else if (providers().length === 0) {<p class=\'muted\'>رکوردی یافت نشد.</p>} @else {<table class=\'tbl\'><thead><tr><th>نوع</th><th>وضعیت</th><th>حالت</th><th>تاخیر</th><th>پیام</th><th></th></tr></thead><tbody>@for (p of providers(); track p.kind) {<tr><td class=\'mono\'>{{ p.kind }}</td><td>{{ p.status }}</td><td>{{ p.mode }}</td><td>{{ p.latencyMs ?? \'—\' }}</td><td>{{ p.message ?? \'—\' }}</td><td><div class=\'form-row\'><select #st><option value=\'up\'>up</option><option value=\'degraded\'>degraded</option><option value=\'down\'>down</option><option value=\'unknown\'>unknown</option></select><button type=\'button\' class=\'btn-outline\' (click)=\'setStatus(p.kind, st.value)\'>ثبت</button><button type=\'button\' class=\'btn-outline\' (click)=\'check(p.kind)\'>بررسی</button></div></td></tr>}</tbody></table>}</div></section>',
  styles: [' .page { display: grid; gap: 0.75rem; padding: 0.5rem 0; } .muted { color: #777; } .card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; } .form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; } label { display: grid; gap: 0.2rem; font-size: 0.85rem; } input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; } .btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; } .btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; } .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; } .tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; } .mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; } .alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; } .alert-ok { background: #eef7ec; border: 1px solid #9cc49a; color: #1d5c1d; border-radius: 6px; padding: 0.6rem; } '],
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