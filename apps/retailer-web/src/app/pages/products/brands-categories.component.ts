import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { CatalogBrand, CatalogCategory } from '../../core/retailer-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { ToastService, AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent } from '@jip/design-system-angular';

/**
 * مدیریت برندها و دسته‌بندی‌های کاتالوگ: هر برند چند دسته‌بندی دارد و
 * هر محصول (SKU) دقیقاً یک دسته‌بندی دارد.
 */
@Component({
  selector: 'app-brands-categories',
  standalone: true,
  imports: [RouterLink, AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent],
  template: `
  <section class="page">
    <jip-page-header title="برندها و دسته‌بندی‌ها" subtitle="هر محصول یک دسته‌بندی دارد و هر دسته‌بندی به یک برند تعلق دارد."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <div class="form-row">
        <a routerLink="/products" class="btn-outline">بازگشت به محصولات</a>
        <a routerLink="/products/new" class="btn-primary">ثبت محصول جدید</a>
        <jip-button variant="secondary" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
      </div>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else {
        <div class="grid2">
          <div>
            <h3>برندها</h3>
            @if (brands().length === 0) {
              <jip-empty-state title="هنوز برندی ثبت نشده است."></jip-empty-state>
            } @else {
              <ul class="lines">
                @for (b of brands(); track b.id) {
                  <li>
                    <jip-button variant="ghost" size="sm" [active]="b.id === selectedBrandId()" (clicked)="selectBrand(b.id)">
                      {{ b.name }} ({{ b.code }})
                    </jip-button>
                  </li>
                }
              </ul>
            }
            <div class="form-row">
              <jip-input label="کد برند" name="bcode" placeholder="tabriz-gold" [value]="brandCode()" (valueChange)="brandCode.set($event)"></jip-input>
              <jip-input label="نام برند" name="bname" placeholder="طلای تبریز" [value]="brandName()" (valueChange)="brandName.set($event)"></jip-input>
              <jip-button variant="secondary" [disabled]="creating()" (clicked)="createBrand(brandCode(), brandName())">افزودن برند</jip-button>
            </div>
          </div>
          <div>
            <h3>دسته‌بندی‌ها</h3>
            @if (selectedBrandId() === null) {
              <p class="muted">یک برند انتخاب کنید تا دسته‌بندی‌های آن را ببینید.</p>
            } @else if (filteredCategories().length === 0) {
              <jip-empty-state title="برای این برند دسته‌بندی ثبت نشده است."></jip-empty-state>
            } @else {
              <jip-table [columns]="categoryColumns" [rows]="filteredCategories()">
                <ng-template jipCell="code" let-c><span class="mono">{{ c.code }}</span></ng-template>
              </jip-table>
            }
            @if (selectedBrandId() !== null) {
              <div class="form-row">
                <jip-input label="کد دسته‌بندی" name="ccode" placeholder="rings" [value]="categoryCode()" (valueChange)="categoryCode.set($event)"></jip-input>
                <jip-input label="نام دسته‌بندی" name="cname" placeholder="انگشتر" [value]="categoryName()" (valueChange)="categoryName.set($event)"></jip-input>
                <jip-button variant="secondary" [disabled]="creating()" (clicked)="createCategory(categoryCode(), categoryName())">افزودن دسته‌بندی</jip-button>
              </div>
            }
          </div>
        </div>
      }
    </jip-card>
  </section>
  `,
  styles: `
.grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: var(--space-4); align-items: start; }
  `,
  host: { dir: 'rtl' },
})
export class BrandsCategoriesComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);
  readonly categoryColumns: TableColumn[] = [
    { key: 'name', label: 'نام' },
    { key: 'code', label: 'کد' },
  ];
  readonly brands = signal<CatalogBrand[]>([]);
  readonly categories = signal<CatalogCategory[]>([]);
  readonly selectedBrandId = signal<string | null>(null);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);
  readonly brandCode = signal('');
  readonly brandName = signal('');
  readonly categoryCode = signal('');
  readonly categoryName = signal('');

  ngOnInit(): void {
    void this.refresh();
  }

  filteredCategories(): CatalogCategory[] {
    const brandId = this.selectedBrandId();
    if (brandId === null) return [];
    return this.categories().filter((c) => c.brandId === brandId);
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
  }

  async createBrand(code: string, name: string): Promise<void> {
    if (code.trim().length === 0 || name.trim().length < 2) {
      this.error.set('کد و نام (دست‌کم ۲ حرف) برند الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      const created = await this.api.createBrand({ code: code.trim(), name: name.trim() });
      this.brands.update((prev) => prev.concat([created]));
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
    const brandId = this.selectedBrandId();
    if (brandId === null || code.trim().length === 0 || name.trim().length < 2) {
      this.error.set('برند، کد و نام (دست‌کم ۲ حرف) دسته‌بندی الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      const created = await this.api.createCategory({ brandId, code: code.trim(), name: name.trim() });
      this.categories.update((prev) => prev.concat([created]));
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
