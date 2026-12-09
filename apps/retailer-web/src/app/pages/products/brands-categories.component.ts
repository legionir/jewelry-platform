import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { CatalogBrand, CatalogCategory } from '../../core/retailer-api.service';
import { ToastService } from '@jip/design-system-angular';

/**
 * مدیریت برندها و دسته‌بندی‌های کاتالوگ: هر برند چند دسته‌بندی دارد و
 * هر محصول (SKU) دقیقاً یک دسته‌بندی دارد.
 */
@Component({
  selector: 'app-brands-categories',
  standalone: true,
  imports: [RouterLink],
  template: `
  <section class="page">
    <h2>برندها و دسته‌بندی‌ها</h2>
    <p class="page-desc">هر محصول یک دسته‌بندی دارد و هر دسته‌بندی به یک برند تعلق دارد.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <div class="form-row">
        <a routerLink="/products" class="btn-outline">بازگشت به محصولات</a>
        <a routerLink="/products/new" class="btn-primary">ثبت محصول جدید</a>
        <button type="button" class="btn-outline" [disabled]="loading()" (click)="refresh()">به‌روزرسانی</button>
      </div>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else {
        <div class="grid2">
          <div>
            <h3>برندها</h3>
            @if (brands().length === 0) {
              <p class="muted">هنوز برندی ثبت نشده است.</p>
            } @else {
              <ul class="lines">
                @for (b of brands(); track b.id) {
                  <li>
                    <button type="button" class="btn-link" [class.active]="b.id === selectedBrandId()" (click)="selectBrand(b.id)">
                      {{ b.name }} ({{ b.code }})
                    </button>
                  </li>
                }
              </ul>
            }
            <div class="form-row">
              <label>کد برند <input #bcode placeholder="tabriz-gold" /></label>
              <label>نام برند <input #bname placeholder="طلای تبریز" /></label>
              <button type="button" class="btn-outline" [disabled]="creating()" (click)="createBrand(bcode.value, bname.value)">افزودن برند</button>
            </div>
          </div>
          <div>
            <h3>دسته‌بندی‌ها</h3>
            @if (selectedBrandId() === null) {
              <p class="muted">یک برند انتخاب کنید تا دسته‌بندی‌های آن را ببینید.</p>
            } @else if (filteredCategories().length === 0) {
              <p class="muted">برای این برند دسته‌بندی ثبت نشده است.</p>
            } @else {
              <table class="tbl">
                <thead><tr><th>نام</th><th>کد</th></tr></thead>
                <tbody>
                  @for (c of filteredCategories(); track c.id) {
                    <tr>
                      <td>{{ c.name }}</td>
                      <td class="mono">{{ c.code }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            }
            @if (selectedBrandId() !== null) {
              <div class="form-row">
                <label>کد دسته‌بندی <input #ccode placeholder="rings" /></label>
                <label>نام دسته‌بندی <input #cname placeholder="انگشتر" /></label>
                <button type="button" class="btn-outline" [disabled]="creating()" (click)="createCategory(ccode.value, cname.value)">افزودن دسته‌بندی</button>
              </div>
            }
          </div>
        </div>
      }
    </div>
  </section>
  `,
  styles: `
.page { display: grid; gap: 0.75rem; padding: 0.5rem 0; }
.page-desc { margin: 0; color: #555; }
.card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; }
.form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; }
label { display: grid; gap: 0.2rem; font-size: 0.85rem; }
input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; }
.btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; text-decoration: none; }
.btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; text-decoration: none; }
.btn-link { background: none; border: none; color: #333; cursor: pointer; padding: 0.15rem 0; }
.btn-link.active { color: #8a6d1c; font-weight: 700; }
.grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1rem; }
.tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; }
.mono { direction: ltr; unicode-bidi: embed; font-size: 0.75rem; }
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
.lines { margin: 0; padding-inline-start: 1.2rem; }
  `,
  host: { dir: 'rtl' },
})
export class BrandsCategoriesComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);
  readonly brands = signal<CatalogBrand[]>([]);
  readonly categories = signal<CatalogCategory[]>([]);
  readonly selectedBrandId = signal<string | null>(null);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);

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
