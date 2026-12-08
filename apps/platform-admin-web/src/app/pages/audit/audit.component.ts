import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { formatDateJalali } from '@jip/formatting';
import { PlatformApiService } from '../../core/platform-api.service';
import type { AdminAuditView } from '../../core/platform-api.service';

/** ردپای حسابرسی اقدام‌های مدیریتی با پالایش کنشگر/کنش. */
@Component({
  selector: 'app-audit',
  standalone: true,
  template: '<section class=\'page\'><h2>حسابرسی مدیریتی</h2>' + '@if (error() !== null) {<div class=\'alert-error\' role=\'alert\'>{{ error() }}</div>}' + '<div class=\'card\'><div class=\'form-row\'><label>کنشگر<input placeholder=\'org-...\' [value]=\'actor()\' (input)=\'actor.set($any($event.target).value)\' /></label><label>کنش<input placeholder=\'action\' [value]=\'action()\' (input)=\'action.set($any($event.target).value)\' /></label><button type=\'button\' class=\'btn-outline\' (click)=\'refresh()\'>نمایش</button></div></div>' + '<div class=\'card\'>@if (loading()) {<p class=\'muted\'>در حال بارگذاری…</p>} @else if (entries().length === 0) {<p class=\'muted\'>رکوردی یافت نشد.</p>} @else {<table class=\'tbl\'><thead><tr><th>زمان</th><th>کنشگر</th><th>کنش</th><th>هدف</th><th>جزئیات</th></tr></thead><tbody>@for (e of entries(); track e.id) {<tr><td>{{ formatAt(e.at) }}</td><td class=\'mono\'>{{ e.actorOrg }}</td><td>{{ e.action }}</td><td>{{ e.target ?? \'—\' }}</td><td>{{ e.detail ?? \'—\' }}</td></tr>}</tbody></table>}</div></section>',
  styles: [' .page { display: grid; gap: 0.75rem; padding: 0.5rem 0; } .muted { color: #777; } .card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; } .form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; } label { display: grid; gap: 0.2rem; font-size: 0.85rem; } input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; } .btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; } .btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; } .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; } .tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; } .mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; } .alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; } .alert-ok { background: #eef7ec; border: 1px solid #9cc49a; color: #1d5c1d; border-radius: 6px; padding: 0.6rem; } '],
  host: { dir: 'rtl' },
})
export class AuditComponent implements OnInit {
  private readonly api = inject(PlatformApiService);

  readonly entries = signal<AdminAuditView[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly actor = signal('');
  readonly action = signal('');

  ngOnInit(): void {
    void this.refresh();
  }

  formatAt(at: string): string {
    return formatDateJalali(at);
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.entries.set(await this.api.listAudit({ actorOrg: this.actor(), action: this.action(), limit: 200 }));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }
}