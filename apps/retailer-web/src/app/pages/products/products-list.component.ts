import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { CatalogBrand, CatalogCategory, CatalogDesign, CatalogFamily, CatalogSku } from '../../core/retailer-api.service';
import type { TableColumn } from '@jip/design-system-angular';
import { ToastService, AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent, SelectComponent } from '@jip/design-system-angular';

/**
 * فهرست و مدیریت محصولات خرده‌فروش: خانواده‌ها، طرح‌ها و SKUها
 * (نمای خصوصی سازمان) + میانبر ثبت محصول جدید.
 */
@Component({
  selector: 'app-products-list',
  standalone: true,
  imports: [RouterLink, AlertComponent, ButtonComponent, CardComponent, EmptyStateComponent, PageHeaderComponent, SpinnerComponent, TableComponent, TableCellDirective, InputComponent, SelectComponent],
  template: `
  <section class="page">
    <jip-page-header title="محصولات" subtitle="مدیریت خانواده‌ها، طرح‌ها و واحدهای فروش (نمای خصوصی سازمان)."></jip-page-header>
    @if (error() !== null) {
      <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
    }
    <jip-card>
      <div class="form-row">
        <a routerLink="/products/new" class="btn-primary">ثبت محصول جدید</a>
        <jip-button variant="secondary" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
      </div>
      @if (loading()) {
        <div class="state-loading" aria-busy="true"><jip-spinner label="در حال بارگذاری…"></jip-spinner></div>
      } @else if (families().length === 0) {
        <jip-empty-state title="هنوز خانواده‌ای ثبت نشده است. از فرم زیر شروع کنید."></jip-empty-state>
      } @else {
        <div class="grid3">
          <div>
            <h3>خانواده‌ها</h3>
            <ul class="lines">
              @for (f of families(); track f.id) {
                <li>
                  <jip-button variant="ghost" size="sm" [active]="f.id === selectedFamilyId()" (clicked)="selectFamily(f.id)">
                    {{ f.name }} ({{ f.code }})
                  </jip-button>
                </li>
              }
            </ul>
            <div class="form-row">
              <jip-input label="کد" name="fcode" placeholder="rings" [value]="familyCode()" (valueChange)="familyCode.set($event)"></jip-input>
              <jip-input label="نام" name="fname" placeholder="انگشتر" [value]="familyName()" (valueChange)="familyName.set($event)"></jip-input>
              <jip-button variant="secondary" [disabled]="creating()" (clicked)="createFamily(familyCode(), familyName())">افزودن</jip-button>
            </div>
          </div>
          <div>
            <h3>طرح‌ها</h3>
            @if (selectedFamilyId() === null) {
              <p class="muted">یک خانواده انتخاب کنید.</p>
            } @else if (designs().length === 0) {
              <jip-empty-state title="طرحی برای این خانواده ثبت نشده است."></jip-empty-state>
            } @else {
              <ul class="lines">
                @for (d of designs(); track d.id) {
                  <li>
                    <jip-button variant="ghost" size="sm" [active]="d.id === selectedDesignId()" (clicked)="selectDesign(d.id)">
                      {{ d.name }} ({{ d.code }})
                    </jip-button>
                  </li>
                }
              </ul>
            }
            @if (selectedFamilyId() !== null) {
              <div class="form-row">
                <jip-input label="کد" name="dcode" placeholder="ring-101" [value]="designCode()" (valueChange)="designCode.set($event)"></jip-input>
                <jip-input label="نام" name="dname" placeholder="انگشتر نگین‌دار" [value]="designNameInput()" (valueChange)="designNameInput.set($event)"></jip-input>
                <jip-input label="وزن (گرم)" name="dweight" placeholder="5.2" inputmode="decimal" [value]="designWeight()" (valueChange)="designWeight.set($event)"></jip-input>
                <jip-input label="عیار" name="dfine" placeholder="750" inputmode="numeric" [value]="designFineness()" (valueChange)="designFineness.set($event)"></jip-input>
                <jip-button variant="secondary" [disabled]="creating()" (clicked)="createDesign(designCode(), designNameInput(), designWeight(), designFineness())">افزودن</jip-button>
              </div>
            }
          </div>
          <div>
            <h3>واحدهای فروش</h3>
            @if (selectedDesignId() === null) {
              <p class="muted">یک طرح انتخاب کنید.</p>
            } @else if (skus().length === 0) {
              <jip-empty-state title="SKU ثبت نشده است."></jip-empty-state>
            } @else {
              <jip-table [columns]="columns" [rows]="skus()">
                <ng-template jipCell="name" let-s>{{ designName(selectedDesignId()) }}</ng-template>
                <ng-template jipCell="category" let-s>{{ categoryName(s.categoryId) }} ({{ brandOfCategory(s.categoryId) }})</ng-template>
                <ng-template jipCell="details" let-s><a [routerLink]="['/products', s.id]">مشاهده</a></ng-template>
              </jip-table>
            }
            @if (selectedDesignId() !== null) {
              <div class="form-row">
                <jip-input label="کد SKU" name="scode" placeholder="RNG-101-A" [value]="skuCode()" (valueChange)="skuCode.set($event)"></jip-input>
                <jip-input label="بارکد" name="sbarcode" placeholder="626..." [value]="skuBarcode()" (valueChange)="skuBarcode.set($event)"></jip-input>
                <jip-select label="دسته‌بندی" name="scat" placeholder="— انتخاب —" [options]="categoryOptions()" [value]="skuCategory()" (valueChange)="skuCategory.set($event)"></jip-select>
                <jip-button variant="secondary" [disabled]="creating()" (clicked)="createSku(skuCode(), skuBarcode(), skuCategory())">افزودن</jip-button>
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
export class ProductsListComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);
  readonly families = signal<CatalogFamily[]>([]);
  readonly designs = signal<CatalogDesign[]>([]);
  readonly columns: TableColumn[] = [
    { key: 'name', label: 'نام' },
    { key: 'sku', label: 'SKU' },
    { key: 'category', label: 'دسته‌بندی' },
    { key: 'details', label: 'جزئیات' },
  ];
  readonly skus = signal<CatalogSku[]>([]);
  readonly brands = signal<CatalogBrand[]>([]);
  readonly categories = signal<CatalogCategory[]>([]);
  readonly familyCode = signal('');
  readonly familyName = signal('');
  readonly designCode = signal('');
  readonly designNameInput = signal('');
  readonly designWeight = signal('');
  readonly designFineness = signal('');
  readonly skuCode = signal('');
  readonly skuBarcode = signal('');
  readonly skuCategory = signal('');
  readonly categoryOptions = computed(() =>
    this.categories().map((c) => ({ value: c.id, label: `${c.name} (${this.brandOfCategory(c.id)})` })),
  );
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
