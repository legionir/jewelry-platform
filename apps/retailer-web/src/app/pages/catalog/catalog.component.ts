import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  FormRowComponent,
  InputComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  SelectComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { formatWeight } from '@jip/formatting';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { PublicCatalogItem } from '../../core/retailer-api.service';

type CatalogRow = {
  sku: string;
  name: string;
  familyLabel: string;
  brandLabel: string;
  categoryLabel: string;
  weightLabel: string;
};

/**
 * صفحه ویترین خرده‌فروش: جست‌وجوی کاتالوگ عمومی محصولات.
 * فقط داده صریحا عمومی نمایش داده می‌شود.
 */
@Component({
  selector: 'app-catalog',
  standalone: true,
  imports: [
    AlertComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    FormRowComponent,
    InputComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    SelectComponent,
    TableCellDirective,
    TableComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <jip-page-header
        [level]="1"
        title="ویترین محصولات"
        subtitle="جست‌وجو در کاتالوگ عمومی محصولات (بدون اطلاعات خصوصی)."
      ></jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''" actionLabel="تلاش مجدد" (action)="search(query())"></jip-alert>
      }

      <jip-card padding="lg">
        <jip-form-row>
          <jip-input
            label="جست‌وجو"
            name="cq"
            placeholder="نام یا شناسه"
            [value]="query()"
            (valueChange)="query.set($event)"
          ></jip-input>
          <jip-select
            label="خانواده"
            name="cfamily"
            [options]="familyOptions()"
            [value]="familyFilter()"
            (valueChange)="familyFilter.set($event)"
          ></jip-select>
          <jip-select
            label="دسته‌بندی"
            name="ccategory"
            [options]="categoryOptions()"
            [value]="categoryFilter()"
            (valueChange)="categoryFilter.set($event)"
          ></jip-select>
          <jip-button variant="secondary" [disabled]="loading()" (clicked)="search(query())">جست‌وجو</jip-button>
        </jip-form-row>
      </jip-card>

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">محصولات ویترین</h2>
          <span class="muted">{{ resultLabel() }}</span>
        </div>
        @if (loading()) {
          <jip-loading-state label="در حال بارگذاری محصولات…"></jip-loading-state>
        } @else if (rows().length === 0) {
          <jip-empty-state
            title="محصولی یافت نشد."
            description="عبارت جست‌وجو یا فیلترها را تغییر دهید."
          ></jip-empty-state>
        } @else {
          <jip-table [columns]="columns" [rows]="rows()" emptyMessage="محصولی یافت نشد.">
            <ng-template jipCell="sku" let-it><span class="mono">{{ it.sku }}</span></ng-template>
            <ng-template jipCell="actions" let-it>
              <jip-button variant="ghost" size="sm" (clicked)="toggleDetails(it.sku)">
                {{ selectedSku() === it.sku ? 'بستن' : 'مشاهده' }}
              </jip-button>
            </ng-template>
          </jip-table>
        }
      </jip-card>

      @if (selectedItem(); as it) {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">جزئیات {{ it.name }}</h2>
            <jip-button variant="ghost" size="sm" (clicked)="selectedSku.set(null)">بستن جزئیات</jip-button>
          </div>
          <dl class="details">
            <div class="row"><dt>نام</dt><dd>{{ it.name }}</dd></div>
            <div class="row"><dt>SKU</dt><dd class="mono">{{ it.sku }}</dd></div>
            <div class="row"><dt>خانواده</dt><dd>{{ it.familyName ?? it.familyId ?? '—' }}</dd></div>
            <div class="row"><dt>برند</dt><dd>{{ it.brandName ?? '—' }}</dd></div>
            <div class="row"><dt>دسته‌بندی</dt><dd>{{ it.categoryName ?? '—' }}</dd></div>
            <div class="row"><dt>وزن</dt><dd>{{ weightLabel(it.weightG) }}</dd></div>
          </dl>
        </jip-card>
      }
    </section>
  `,
  host: { dir: 'rtl' },
})
export class CatalogComponent implements OnInit {
  private readonly api = inject(RetailerApiService);

  readonly columns: TableColumn[] = [
    { key: 'name', label: 'نام' },
    { key: 'sku', label: 'SKU' },
    { key: 'familyLabel', label: 'خانواده' },
    { key: 'brandLabel', label: 'برند' },
    { key: 'categoryLabel', label: 'دسته' },
    { key: 'weightLabel', label: 'وزن' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly query = signal('');
  readonly familyFilter = signal('');
  readonly categoryFilter = signal('');
  readonly items = signal<PublicCatalogItem[]>([]);
  readonly loading = signal(false);
  readonly searched = signal(false);
  readonly error = signal<string | null>(null);
  readonly selectedSku = signal<string | null>(null);

  readonly familyOptions = computed(() => {
    const seen = new Map<string, string>();
    for (const it of this.items()) {
      if (it.familyId !== undefined && !seen.has(it.familyId)) {
        seen.set(it.familyId, it.familyName ?? it.familyId);
      }
    }
    const options = [{ value: '', label: 'همه' }];
    for (const [value, label] of seen.entries()) {
      options.push({ value: value, label: label });
    }
    return options;
  });

  readonly categoryOptions = computed(() => {
    const names = new Set<string>();
    for (const it of this.items()) {
      if (it.categoryName !== undefined && it.categoryName.length > 0) {
        names.add(it.categoryName);
      }
    }
    const options = [{ value: '', label: 'همه' }];
    for (const name of names) {
      options.push({ value: name, label: name });
    }
    return options;
  });

  readonly rows = computed<CatalogRow[]>(() => {
    const family = this.familyFilter();
    const category = this.categoryFilter();
    return this.items()
      .filter((it) => family.length === 0 || it.familyId === family)
      .filter((it) => category.length === 0 || it.categoryName === category)
      .map((it) => ({
        sku: it.sku,
        name: it.name,
        familyLabel: it.familyName ?? it.familyId ?? '—',
        brandLabel: it.brandName ?? '—',
        categoryLabel: it.categoryName ?? '—',
        weightLabel: this.weightLabel(it.weightG),
      }));
  });

  readonly selectedItem = computed(
    () => this.items().find((it) => it.sku === this.selectedSku()) ?? null,
  );

  readonly resultLabel = computed(() => this.rows().length + ' محصول');

  ngOnInit(): void {
    void this.search('');
  }

  weightLabel(raw: string | undefined): string {
    if (raw === undefined || raw.length === 0) return '—';
    const n = Number(raw);
    if (!Number.isFinite(n)) return raw;
    try {
      return formatWeight(n);
    } catch {
      return raw + ' گرم';
    }
  }

  toggleDetails(sku: string): void {
    this.selectedSku.update((current) => (current === sku ? null : sku));
  }

  async search(q: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.familyFilter.set('');
      this.categoryFilter.set('');
      this.selectedSku.set(null);
      this.items.set(await this.api.searchCatalog(q.trim()));
      this.searched.set(true);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای جست‌وجو');
    } finally {
      this.loading.set(false);
    }
  }
}
