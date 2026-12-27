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
  ToastService,
} from '@jip/design-system-angular';
import { KeifiApiService } from '../../core/keifi-api.service';
import type { TradeTemplate } from '../../core/keifi-api.service';

/**
 * صفحه قالب‌های معامله کیفی: قالب صنفی قابل تنظیم بدون fork کردن هسته.
 * توافق بدون تحویل تأییدشده، موجودی فیزیکی را تغییر نمی‌دهد.
 */
@Component({
  selector: 'app-trade-templates',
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
    <section class="page" dir="rtl">
      <jip-page-header
        [level]="1"
        title="قالب‌های معاملات"
        subtitle="قالب‌های صنفی معاملات کیفی؛ هر معامله از یک قالب فعال ساخته می‌شود."
      >
        <jip-button variant="primary" (clicked)="scrollToForm()">قالب جدید</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''" actionLabel="تلاش مجدد" (action)="refresh()"></jip-alert>
      }

      <jip-card padding="lg" id="template-form">
        <div class="section-head">
          <h2 class="section-title">قالب جدید</h2>
        </div>
        <jip-form-row>
          <jip-input
            label="کد"
            name="tcode"
            placeholder="GOLD-BUY"
            [value]="code()"
            (valueChange)="code.set($event)"
          ></jip-input>
          <jip-input
            label="نام قالب"
            name="ttitle"
            placeholder="خرید طلا"
            [value]="title()"
            (valueChange)="title.set($event)"
          ></jip-input>
          <jip-button variant="primary" [disabled]="creating()" (clicked)="create(code(), title())">
            {{ creating() ? 'در حال ایجاد…' : 'ایجاد قالب' }}
          </jip-button>
        </jip-form-row>
      </jip-card>

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">فهرست قالب‌ها</h2>
          <jip-button variant="secondary" size="sm" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
        </div>
        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری قالب‌ها…"></jip-loading-state>
        } @else if (items().length === 0) {
          <jip-empty-state
            title="قالبی ثبت نشده است."
            description="از فرم بالا اولین قالب معامله را ایجاد کنید."
          ></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="items()">
            <ng-template jipCell="title" let-t>{{ t.title }}</ng-template>
            <ng-template jipCell="code" let-t><span class="mono">{{ t.code }}</span></ng-template>
            <ng-template jipCell="active" let-t>
              <jip-badge
                [variant]="t.active ? 'success' : 'info'"
                [label]="t.active ? 'فعال' : 'غیرفعال'"
              ></jip-badge>
            </ng-template>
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
    { key: 'title', label: 'نام' },
    { key: 'code', label: 'کد' },
    { key: 'active', label: 'وضعیت' },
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

  scrollToForm(): void {
    if (typeof document !== 'undefined') {
      const form = document.getElementById('template-form');
      if (form !== null) {
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.items.set(await this.api.listTemplates());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطا در دریافت قالب‌ها.');
    } finally {
      this.loading.set(false);
    }
  }

  async create(code: string, title: string): Promise<void> {
    if (code.trim().length === 0 || title.trim().length === 0) {
      this.error.set('کد و نام قالب الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      await this.api.createTemplate({ code: code.trim(), title: title.trim() });
      this.toast.success('قالب با موفقیت ثبت شد.');
      this.code.set('');
      this.title.set('');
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
