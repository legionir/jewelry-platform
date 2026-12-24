import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { KeifiApiService } from '../../core/keifi-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, ToastService, TableComponent, TableCellDirective, InputComponent } from '@jip/design-system-angular';
import type { TradeTemplate } from '../../core/keifi-api.service';

/**
 * صفحه قالب‌های معامله کیفی: قالب صنفی قابل تنظیم بدون fork کردن هسته.
 * توافق بدون تحویل تأییدشده، موجودی فیزیکی را تغییر نمی‌دهد.
 */
@Component({
  selector: 'app-trade-templates',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent],
  template: `
  <section class="page">
    <jip-page-header title="قالب‌های معامله" subtitle="قالب‌های صنفی معاملات کیفی؛ هر معامله از یک قالب فعال ساخته می‌شود."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <h3>قالب جدید</h3>
      <div class="form-row">
        <jip-input label="کد" name="tcode" placeholder="GOLD-BUY" [value]="code()" (valueChange)="code.set($event)"></jip-input>
        <jip-input label="عنوان" name="ttitle" placeholder="خرید طلا" [value]="title()" (valueChange)="title.set($event)"></jip-input>
        <jip-button variant="primary" [disabled]="creating()" (clicked)="create(code(), title())">
          {{ creating() ? 'در حال ثبت…' : 'ثبت قالب' }}
        </jip-button>
      </div>
    </jip-card>
    <jip-card>
      <h3>فهرست قالب‌ها</h3>
      <jip-button variant="secondary" (clicked)="refresh()">به‌روزرسانی</jip-button>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (items().length === 0) {
        <jip-empty-state title="قالب فعالی تعریف نشده است."></jip-empty-state>
      } @else {
        <jip-table [columns]="columns" [rows]="items()">
          <ng-template jipCell="active" let-t>{{ t.active ? 'بله' : 'خیر' }}</ng-template>
        </jip-table>
      }
    </jip-card>
  </section>
  `,
  host: { dir: 'rtl' },
})
export class TradeTemplatesComponent implements OnInit {
  private readonly api = inject(KeifiApiService);
  private readonly toast = inject(ToastService);

  readonly columns: TableColumn[] = [
    { key: 'code', label: 'کد' },
    { key: 'title', label: 'عنوان' },
    { key: 'active', label: 'فعال' },
  ];
  readonly code = signal('');
  readonly title = signal('');
  readonly items = signal<TradeTemplate[]>([]);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listTemplates());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async create(code: string, title: string): Promise<void> {
    if (code.trim().length === 0 || title.trim().length === 0) {
      this.error.set('کد و عنوان الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createTemplate({ code: code.trim(), title: title.trim() });
      this.toast.success('قالب با موفقیت ثبت شد.');
      await this.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }
}
