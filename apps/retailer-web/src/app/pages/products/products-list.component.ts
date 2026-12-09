import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { CatalogBrand, CatalogCategory, CatalogDesign, CatalogFamily, CatalogSku } from '../../core/retailer-api.service';
import { ToastService } from '@jip/design-system-angular';

/**
 * فهرست و مدیریت محصولات خرده‌فروش: خانواده‌ها، طرح‌ها و SKUها
 * (نمای خصوصی سازمان) + میانبر ثبت محصول جدید.
 */
@Component({
  selector: 'app-products-list',
  standalone: true,
  imports: [RouterLink],
  template: `
  <section class="page">
    <h2>محصولات</h2>
    <p class="page-desc">مدیریت خانواده‌ها، طرح‌ها و واحدهای فروش (نمای خصوصی سازمان).</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <div class="form-row">
        <a routerLink="/products/new" class="btn-primary">ثبت محصول جدید</a>
        <button type="button" class="btn-outline" [disabled]="loading()" (click)="refresh()">به‌روزرسانی</button>
      </div>
      @if (loading()) {
        <p class="muted">در حال بارگذاری…</p>
      } @else if (families().length === 0) {
        <p class="muted">هنوز خانواده‌ای ثبت نشده است. از فرم زیر شروع کنید.</p>
      } @else {
        <div class="grid3">
          <div>
            <h3>خانواده‌ها</h3>
            <ul class="lines">
              @for (f of families(); track f.id) {
                <li>
                  <button type="button" class="btn-link" [class.active]="f.id === selectedFamilyId()" (click)="selectFamily(f.id)">
                    {{ f.name }} ({{ f.code }})
                  </button>
                </li>
              }
            </ul>
            <div class="form-row">
              <label>کد <input #fcode placeholder="rings" /></label>
              <label>نام <input #fname placeholder="انگشتر" /></label>
              <button type="button" class="btn-outline" [disabled]="creating()" (click)="createFamily(fcode.value, fname.value)">افزودن</button>
            </div>
          </div>
          <div>
            <h3>طرح‌ها</h3>
            @if (selectedFamilyId() === null) {
              <p class="muted">یک خانواده انتخاب کنید.</p>
            } @else if (designs().length === 0) {
              <p class="muted">طرحی برای این خانواده ثبت نشده است.</p>
            } @else {
              <ul class="lines">
                @for (d of designs(); track d.id) {
                  <li>
                    <button type="button" class="btn-link" [class.active]="d.id === selectedDesignId()" (click)="selectDesign(d.id)">
                      {{ d.name }} ({{ d.code }})
                    </button>
                  </li>
                }
              </ul>
            }
            @if (selectedFamilyId() !== null) {
              <div class="form-row">
                <label>کد <input #dcode placeholder="ring-101" /></label>
                <label>نام <input #dname placeholder="انگشتر نگین‌دار" /></label>
                <label>وزن (گرم) <input #dweight placeholder="5.2" inputmode="decimal" /></label>
                <label>عیار <input #dfine placeholder="750" inputmode="numeric" /></label>
                <button type="button" class="btn-outline" [disabled]="creating()" (click)="createDesign(dcode.value, dname.value, dweight.value, dfine.value)">افزودن</button>
              </div>
            }
          </div>
          <div>
            <h3>واحدهای فروش</h3>
            @if (selectedDesignId() === null) {
              <p class="muted">یک طرح انتخاب کنید.</p>
            } @else if (skus().length === 0) {
              <p class="muted">SKU ثبت نشده است.</p>
            } @else {
              <table class="tbl">
                <thead><tr><th>نام</th><th>SKU</th><th>دسته‌بندی</th><th>جزئیات</th></tr></thead>
                <tbody>
                  @for (s of skus(); track s.id) {
                    <tr>
                      <td>{{ designName(selectedDesignId()) }}</td>
                      <td>{{ s.skuCode }}</td>
                      <td>{{ categoryName(s.categoryId) }} ({{ brandOfCategory(s.categoryId) }})</td>
                      <td><a [routerLink]="['/products', s.id]">مشاهده</a></td>
                    </tr>
                  }
                </tbody>
              </table>
            }
            @if (selectedDesignId() !== null) {
              <div class="form-row">
                <label>کد SKU <input #scode placeholder="RNG-101-A" /></label>
                <label>بارکد <input #sbarcode placeholder="626..." /></label>
                <label>دسته‌بندی
                  <select #scat aria-label="دسته‌بندی">
                    <option value="">— انتخاب —</option>
                    @for (c of categories(); track c.id) {
                      <option [value]="c.id">{{ c.name }} ({{ brandOfCategory(c.id) }})</option>
                    }
                  </select>
                </label>
                <button type="button" class="btn-outline" [disabled]="creating()" (click)="createSku(scode.value, sbarcode.value, scat.value)">افزودن</button>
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
input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; background: #fff; }
.btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; text-decoration: none; }
.btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; }
.btn-link { background: none; border: none; color: #333; cursor: pointer; padding: 0.15rem 0; }
.btn-link.active { color: #8a6d1c; font-weight: 700; }
.grid3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1rem; }
.tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.tbl th, .tbl td { border-bottom: 1px solid #eee3c8; padding: 0.4rem; text-align: start; }
.muted { color: #777; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
.lines { margin: 0; padding-inline-start: 1.2rem; }
  `,
  host: { dir: 'rtl' },
})
export class ProductsListComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);
  readonly families = signal<CatalogFamily[]>([]);
  readonly designs = signal<CatalogDesign[]>([]);
  readonly skus = signal<CatalogSku[]>([]);
  readonly brands = signal<CatalogBrand[]>([]);
  readonly categories = signal<CatalogCategory[]>([]);
  readonly selectedFamilyId = signal<string | null>(null);
  readonly selectedDesignId = signal<string | null>(null);
  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.refresh();
  }

  designName(id: string | null): string {
    if (id === null) return '—';
    return this.designs().find((d) => d.id === id)?.name ?? '—';
  }

  categoryName(id: string): string {
    return this.categories().find((c) => c.id === id)?.name ?? '—';
  }

  brandOfCategory(id: string): string {
    const cat = this.categories().find((c) => c.id === id);
    if (cat === undefined) return '—';
    return this.brands().find((b) => b.id === cat.brandId)?.name ?? '—';
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const families = await this.api.listFamilies();
      this.families.set(families);
      const [brands, categories] = await Promise.all([this.api.listBrands(), this.api.listCategories()]);
      this.brands.set(brands);
      this.categories.set(categories);
      if (this.selectedFamilyId() !== null) {
        await this.loadDesigns(this.selectedFamilyId() as string);
      }
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async selectFamily(id: string): Promise<void> {
    this.selectedFamilyId.set(id);
    this.selectedDesignId.set(null);
    this.skus.set([]);
    await this.loadDesigns(id);
  }

  async loadDesigns(familyId: string): Promise<void> {
    try {
      this.designs.set(await this.api.listDesigns(familyId));
      if (this.selectedDesignId() !== null) {
        await this.loadSkus(this.selectedDesignId() as string);
      }
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری طرح‌ها');
    }
  }

  async selectDesign(id: string): Promise<void> {
    this.selectedDesignId.set(id);
    await this.loadSkus(id);
  }

  async loadSkus(designId: string): Promise<void> {
    try {
      this.skus.set(await this.api.listSkus(designId));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری SKUها');
    }
  }

  async createFamily(code: string, name: string): Promise<void> {
    if (code.trim().length === 0 || name.trim().length < 2) {
      this.error.set('کد و نام (دست‌کم ۲ حرف) خانواده الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      const created = await this.api.createFamily({ code: code.trim(), name: name.trim() });
      this.families.update((prev) => prev.concat([created]));
      this.toast.success('خانواده ساخته شد.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }

  async createDesign(code: string, name: string, weight: string, fineness: string): Promise<void> {
    const familyId = this.selectedFamilyId();
    if (familyId === null || code.trim().length === 0 || name.trim().length < 2) {
      this.error.set('خانواده، کد و نام (دست‌کم ۲ حرف) طرح الزامی‌اند.');
      return;
    }
    const finenessNum = fineness.trim().length > 0 ? Number(fineness.trim()) : 750;
    if (!Number.isInteger(finenessNum) || finenessNum < 1 || finenessNum > 1000) {
      this.error.set('عیار باید عدد صحیح ۱ تا ۱۰۰۰ باشد.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      const created = await this.api.createDesign({
        familyId: familyId,
        code: code.trim(),
        name: name.trim(),
        ...(weight.trim().length > 0 ? { defaultWeightG: weight.trim() } : {}),
        defaultFineness: finenessNum,
      });
      this.designs.update((prev) => prev.concat([created]));
      this.toast.success('طرح ساخته شد.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }

  async createSku(skuCode: string, barcode: string, categoryId: string): Promise<void> {
    const designId = this.selectedDesignId();
    if (designId === null || skuCode.trim().length === 0) {
      this.error.set('طرح و کد SKU الزامی‌اند.');
      return;
    }
    if (categoryId.length === 0) {
      this.error.set('دسته‌بندی محصول الزامی است.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      const created = await this.api.createSku({
        designId: designId,
        categoryId: categoryId,
        skuCode: skuCode.trim(),
        ...(barcode.trim().length > 0 ? { barcode: barcode.trim() } : {}),
      });
      this.skus.update((prev) => prev.concat([created]));
      this.toast.success('واحد فروش ساخته شد.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.creating.set(false);
    }
  }
}
