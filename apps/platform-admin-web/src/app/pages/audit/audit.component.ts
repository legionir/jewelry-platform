import { Component, inject, signal } from '@angular/core';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent } from '@jip/design-system-angular';
import type { OnInit } from '@angular/core';
import { formatDateJalali } from '@jip/formatting';
import { PlatformApiService } from '../../core/platform-api.service';
import type { AdminAuditView } from '../../core/platform-api.service';

/** ردپای حسابرسی اقدام‌های مدیریتی با پالایش کنشگر/کنش. */
@Component({
  selector: 'app-audit',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent],
  template: `
  <section class="page"><jip-page-header title="حسابرسی مدیریتی"></jip-page-header>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}<jip-card><div class="form-row"><label>کنشگر<input placeholder='org-...' [value]='actor()' (input)='actor.set($any($event.target).value)' /></label><label>کنش<input placeholder='action' [value]='action()' (input)='action.set($any($event.target).value)' /></label><jip-button variant="secondary" (clicked)='refresh()'>نمایش</jip-button></div></jip-card><jip-card>@if (loading()) {<div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>} @else if (entries().length === 0) {
        <jip-empty-state title="رکوردی یافت نشد."></jip-empty-state>} @else {<table class="tbl"><thead><tr><th>زمان</th><th>کنشگر</th><th>کنش</th><th>هدف</th><th>جزئیات</th></tr></thead><tbody>@for (e of entries(); track e.id) {<tr><td>{{ formatAt(e.at) }}</td><td class="mono">{{ e.actorOrg }}</td><td>{{ e.action }}</td><td>{{ e.target ?? '—' }}</td><td>{{ e.detail ?? '—' }}</td></tr>}</tbody></table>}</jip-card></section>
  `,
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