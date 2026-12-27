import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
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
  ToastService,
} from '@jip/design-system-angular';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { CatalogBrand, CatalogCategory } from '../../core/retailer-api.service';

/**
 * مدیریت برندها و دسته‌بندی‌های کاتالوگ: هر برند چند دسته‌بندی دارد و
 * هر محصول (SKU) دقیقاً یک دسته‌بندی دارد.
 */
@Component({
  selector: 'app-brands-categories',
  standalone: true,
  imports: [
    RouterLink,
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
        title="برندها و دسته‌بندی‌ها"
        subtitle="هر محصول یک دسته‌بندی دارد و هر دسته‌بندی به یک برند تعلق دارد."
      >
        <jip-button variant="secondary" routerLink="/products">بازگشت به محصولات</jip-button>
        <jip-button variant="primary" routerLink="/products/new">ثبت محصول جدید</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
      }

      @if (loading()) {
        <jip-loading-state label="در حال بارگذاری برندها و دسته‌بندی‌ها…"></jip-loading-state>
      } @else {
        <div class="grid2">
          <jip-card padding="lg">
            <div class="section-head">
              <h2 class="section-title">برندها</h2>
              <jip-button variant="secondary" size="sm" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
            </div>
            @if (brands().length === 0) {
              <jip-empty-state title="هنوز برندی ثبت نشده است." description="از فرم پایین برند جدید بسازید."></jip-empty-state>
            } @else {
              <jip-table [columns]="brandColumns" [rows]="brands()" emptyMessage="برندی ثبت نشده است.">
                <ng-template jipCell="description" let-b>{{ b.description.length > 0 ? b.description : '—' }}</ng-template>
                <ng-template jipCell="actions" let-b>
                  <jip-button variant="ghost" size="sm" [active]="b.id === selectedBrandId()" (clicked)="selectBrand(b.id)">مشاهده</jip-button>
                </ng-template>
              </jip-table>
            }
            <jip-form-row>
              <jip-input label="کد برند" name="bcode" placeholder="tabriz-gold" [value]="brandCode()" (valueChange)="brandCode.set($event)"></jip-input>
              <jip-input label="نام برند" name="bname" placeholder="طلای تبریز" [value]="brandName()" (valueChange)="brandName.set($event)"></jip-input>
              <jip-input label="توضیح" name="bdesc" placeholder="توضیح اختیاری" [value]="brandDesc()" (valueChange)="brandDesc.set($event)"></jip-input>
              <jip-button variant="secondary" [disabled]="creating()" (clicked)="createBrand(brandCode(), brandName(), brandDesc())">افزودن برند</jip-button>
            </jip-form-row>
          </jip-card>

          <jip-card padding="lg">
            <div class="section-head">
              <h2 class="section-title">دسته‌بندی‌ها</h2>
              @if (selectedBrandId() !== null) {
                <jip-button variant="ghost" size="sm" (clicked)="selectedBrandId.set(null)">نمایش همه</jip-button>
              }
            </div>
            @if (categoryRows().length === 0) {
              <jip-empty-state title="دسته‌بندی ثبت نشده است." description="از فرم پایین دسته‌بندی جدید بسازید."></jip-empty-state>
            } @else {
              <jip-table [columns]="categoryColumns" [rows]="categoryRows()" emptyMessage="دسته‌بندی ثبت نشده است.">
                <ng-template jipCell="code" let-c><span class="mono">{{ c.code }}</span></ng-template>
                <ng-template jipCell="actions" let-c>
                  <jip-button variant="ghost" size="sm" (clicked)="selectBrand(c.brandId)">مشاهده</jip-button>
                </ng-template>
              </jip-table>
            }
            <jip-form-row>
              <jip-select
                label="برند"
                name="cbrand"
                [options]="brandOptions()"
                [value]="categoryBrandId()"
                (valueChange)="categoryBrandId.set($event)"
              ></jip-select>
              <jip-input label="کد دسته‌بندی" name="ccode" placeholder="rings" [value]="categoryCode()" (valueChange)="categoryCode.set($event)"></jip-input>
              <jip-input label="نام دسته‌بندی" name="cname" placeholder="انگشتر" [value]="categoryName()" (valueChange)="categoryName.set($event)"></jip-input>
              <jip-button variant="primary" [disabled]="creating()" (clicked)="createCategory(categoryCode(), categoryName())">افزودن دسته‌بندی</jip-button>
            </jip-form-row>
          </jip-card>
        </div>
      }
    </section>
  `,
  host: { dir: 'rtl' },
})
export class BrandsCategoriesComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);

  readonly brandColumns: TableColumn[] = [
    { key: 'name', label: 'نام' },
    { key: 'description', label: 'توضیح' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly categoryColumns: TableColumn[] = [
    { key: 'name', label: 'نام' },
    { key: 'brandLabel', label: 'برند' },
    { key: 'code', label: 'کد' },
    { key: 'actions', label: 'عملیات' },
  ];

  readonly brands = signal<CatalogBrand[]>([]);
  readonly categories = signal<CatalogCategory[]>([]);
  readonly selectedBrandId = signal<string | null>(null);
  readonly categoryBrandId = signal('');
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);
  readonly brandCode = signal('');
  readonly brandName = signal('');
  readonly brandDesc = signal('');
  readonly categoryCode = signal('');
  readonly categoryName = signal('');

  readonly brandOptions = computed(() => {
    const options = [{ value: '', label: '— انتخاب —' }];
    for (const b of this.brands()) {
      options.push({ value: b.id, label: b.name + ' (' + b.code + ')' });
    }
    return options;
  });

  readonly categoryRows = computed(() => {
    const brandId = this.selectedBrandId();
    return this.categories()
      .filter((c) => brandId === null || c.brandId === brandId)
      .map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        brandId: c.brandId,
        brandLabel: this.brandNameOf(c.brandId),
      }));
  });

  ngOnInit(): void {
    void this.refresh();
  }

  brandNameOf(id: string): string {
    return this.brands().find((b) => b.id === id)?.name ?? '—';
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [brands, categories] = await Promise.all([
        this.api.listBrands(),
        this.api.listCategories(),
      ]);
      this.brands.set(brands);
      this.categories.set(categories);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  selectBrand(id: string): void {
    this.selectedBrandId.set(this.selectedBrandId() === id ? null : id);
    this.categoryBrandId.set(id);
  }

  async createBrand(code: string, name: string, description: string): Promise<void> {
    if (code.trim().length === 0 || name.trim().length < 2) {
      this.error.set('کد و نام (دست‌کم ۲ حرف) برند الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      const desc = description.trim();
      const created = await this.api.createBrand({
        code: code.trim(),
        name: name.trim(),
        ...(desc.length > 0 ? { description: desc } : {}),
      });
      this.brands.update((prev) => prev.concat([created]));
      this.brandCode.set('');
      this.brandName.set('');
      this.brandDesc.set('');
      this.toast.success('برند ساخته شد.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }

  async createCategory(code: string, name: string): Promise<void> {
    const brandId = this.categoryBrandId();
    if (brandId.length === 0 || code.trim().length === 0 || name.trim().length < 2) {
      this.error.set('برند، کد و نام (دست‌کم ۲ حرف) دسته‌بندی الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      const created = await this.api.createCategory({ brandId: brandId, code: code.trim(), name: name.trim() });
      this.categories.update((prev) => prev.concat([created]));
      this.categoryCode.set('');
      this.categoryName.set('');
      this.toast.success('دسته‌بندی ساخته شد.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }
}
