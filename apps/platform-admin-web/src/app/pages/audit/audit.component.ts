import { Component, inject, signal } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent } from '@jip/design-system-angular';
import type { OnInit } from '@angular/core';
import { formatDateJalali } from '@jip/formatting';
import { PlatformApiService } from '../../core/platform-api.service';
import type { AdminAuditView } from '../../core/platform-api.service';

/** ردپای حسابرسی اقدام‌های مدیریتی با پالایش کنشگر/کنش. */
@Component({
  selector: 'app-audit',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, InputComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective],
  template: `
  <section class="page"><jip-page-header title="حسابرسی مدیریتی"></jip-page-header>@if (error() !== null) {<jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>}<jip-card><div class="form-row"><jip-input label="کنشگر" name="actor" placeholder="org-..." [value]="actor()" (valueChange)="actor.set($event)"></jip-input><jip-input label="کنش" name="action" placeholder="action" [value]="action()" (valueChange)="action.set($event)"></jip-input><jip-button variant="secondary" (clicked)='refresh()'>نمایش</jip-button></div></jip-card><jip-card>@if (loading()) {<div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>} @else if (entries().length === 0) {
        <jip-empty-state title="رکوردی یافت نشد."></jip-empty-state>} @else {<jip-table [columns]="columns" [rows]="entries()">
  <ng-template jipCell="at" let-e>{{ formatAt(e.at) }}</ng-template>
  <ng-template jipCell="actor" let-e><span class="mono">{{ e.actorOrg }}</span></ng-template>
  <ng-template jipCell="target" let-e>{{ e.target ?? '—' }}</ng-template>
  <ng-template jipCell="detail" let-e>{{ e.detail ?? '—' }}</ng-template>
</jip-table>}</jip-card></section>
  `,
  host: { dir: 'rtl' },
})
export class AuditComponent implements OnInit {
  private readonly api = inject(PlatformApiService);

  readonly columns: TableColumn[] = [
    { key: 'at', label: 'زمان' },
    { key: 'actor', label: 'کنشگر' },
    { key: 'action', label: 'کنش' },
    { key: 'target', label: 'هدف' },
    { key: 'detail', label: 'جزئیات' },
  ];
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