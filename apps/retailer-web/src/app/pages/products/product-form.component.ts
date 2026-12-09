import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { CatalogBrand, CatalogCategory, CatalogFamily } from '../../core/retailer-api.service';
import { ConfirmDialogComponent, ToastService } from '@jip/design-system-angular';

/**
 * فرم ثبت محصول جدید: خانواده (موجود/جدید) ← طرح ← واحد فروش + واریانت‌ها.
 * ایجاد زنجیره‌ای در یک گام انجام می‌شود تا محصول بلافاصله جزئیات داشته باشد.
 */
@Component({
  selector: 'app-product-form',
  standalone: true,
  imports: [RouterLink, ConfirmDialogComponent],
  template: `
  <section class="page">
    <h2>ثبت محصول جدید</h2>
    <p class="page-desc">خانواده، طرح و واحد فروش را در یک گام ثبت کنید؛ سپس تصویر و جزئیات را در صفحه محصول تکمیل کنید.</p>
    @if (error() !== null) {
      <div class="alert-error" role="alert">{{ error() }}</div>
    }
    <div class="card">
      <h3>خانواده</h3>
      <div class="form-row">
        <label>حالت
          <select (change)="familyMode.set($any($event.target).value === 'new' ? 'new' : 'existing')" aria-label="حالت خانواده">
            <option value="existing">انتخاب از موجود</option>
            <option value="new">خانواده جدید</option>
          </select>
        </label>
        @if (familyMode() === 'existing') {
          <label>خانواده
            <select (change)="familyId.set($any($event.target).value)" aria-label="خانواده">
              <option value="">— انتخاب —</option>
              @for (f of families(); track f.id) {
                <option [value]="f.id">{{ f.name }} ({{ f.code }})</option>
              }
            </select>
          </label>
        } @else {
          <label>کد خانواده <input [value]="newFamilyCode()" (input)="newFamilyCode.set($any($event.target).value)" placeholder="rings" /></label>
          <label>نام خانواده <input [value]="newFamilyName()" (input)="newFamilyName.set($any($event.target).value)" placeholder="انگشتر" /></label>
        }
      </div>
    </div>
    <div class="card">
      <h3>طرح</h3>
      <div class="form-row">
        <label>کد طرح <input [value]="designCode()" (input)="designCode.set($any($event.target).value)" placeholder="ring-101" /></label>
        <label>نام طرح <input [value]="designName()" (input)="designName.set($any($event.target).value)" placeholder="انگشتر نگین‌دار" /></label>
      </div>
      <div class="form-row">
        <label>وزن پیش‌فرض (گرم) <input [value]="designWeight()" (input)="designWeight.set($any($event.target).value)" placeholder="5.2" inputmode="decimal" /></label>
        <label>عیار (۱ تا ۱۰۰۰) <input [value]="designFineness()" (input)="designFineness.set($any($event.target).value)" placeholder="750" inputmode="numeric" /></label>
        <label>توضیح طرح <input [value]="designDesc()" (input)="designDesc.set($any($event.target).value)" placeholder="توضیح اختیاری" /></label>
      </div>
    </div>
    <div class="card">
      <h3>برند و دسته‌بندی</h3>
      <div class="form-row">
        <label>برند
          <select (change)="selectedBrandId.set($any($event.target).value); categoryId.set('')" aria-label="برند">
            <option value="">— انتخاب —</option>
            @for (b of brands(); track b.id) {
              <option [value]="b.id">{{ b.name }} ({{ b.code }})</option>
            }
          </select>
        </label>
        @if (selectedBrandId().length > 0) {
          <label>دسته‌بندی
            <select (change)="categoryId.set($any($event.target).value)" aria-label="دسته‌بندی">
              <option value="">— انتخاب —</option>
              @for (c of brandCategories(); track c.id) {
                <option [value]="c.id">{{ c.name }} ({{ c.code }})</option>
              }
            </select>
          </label>
        }
        <a routerLink="/products/brands">مدیریت برندها و دسته‌بندی‌ها</a>
      </div>
    </div>
    <div class="card">
      <h3>واحد فروش</h3>
      <div class="form-row">
        <label>کد SKU <input [value]="skuCode()" (input)="skuCode.set($any($event.target).value)" placeholder="RNG-101-A" /></label>
        <label>بارکد <input [value]="barcode()" (input)="barcode.set($any($event.target).value)" placeholder="اختیاری" /></label>
        <label>توضیح <input [value]="skuDesc()" (input)="skuDesc.set($any($event.target).value)" placeholder="اختیاری" /></label>
      </div>
      <div class="form-row">
        <label>ویژگی واریانت <input #vkey placeholder="size" /></label>
        <label>مقدار <input #vval placeholder="54" /></label>
        <button type="button" class="btn-outline" (click)="addVariant(vkey.value, vval.value); vkey.value=''; vval.value=''">افزودن واریانت</button>
      </div>
      @if (variants().length > 0) {
        <ul class="lines">
          @for (v of variants(); track v.attributeKey + '=' + v.attributeValue) {
            <li>{{ v.attributeKey }}: {{ v.attributeValue }}
              <button type="button" class="btn-link" (click)="removeVariant(v.attributeKey, v.attributeValue)">حذف</button>
            </li>
          }
        </ul>
      }
    </div>
    <div class="form-row">
      <button type="button" class="btn-primary" [disabled]="saving()" (click)="submit()">
        {{ saving() ? 'در حال ثبت…' : 'ثبت محصول' }}
      </button>
      <button type="button" class="btn-outline" (click)="onCancel()">انصراف</button>
      <a routerLink="/products">بازگشت به فهرست</a>
    </div>
    <jip-confirm-dialog
      [open]="cancelOpen()"
      title="انصراف از ثبت محصول؟"
      message="تغییرات ذخیره‌نشده از بین می‌رود."
      confirmText="بله، انصراف"
      cancelText="ادامه ثبت"
      (confirm)="confirmCancel()"
      (cancel)="cancelOpen.set(false)"
    ></jip-confirm-dialog>
  </section>
  `,
  styles: `
.page { display: grid; gap: 0.75rem; padding: 0.5rem 0; }
.page-desc { margin: 0; color: #555; }
.card { border: 1px solid #e3d9c2; border-radius: 8px; padding: 1rem; background: #fffdf7; display: grid; gap: 0.6rem; }
.form-row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: end; }
label { display: grid; gap: 0.2rem; font-size: 0.85rem; }
input, select { padding: 0.35rem 0.5rem; border: 1px solid #cbbf9f; border-radius: 6px; background: #fff; }
.btn-primary { background: #8a6d1c; color: #fff; border: none; border-radius: 6px; padding: 0.45rem 1rem; cursor: pointer; }
.btn-outline { background: transparent; border: 1px solid #8a6d1c; color: #8a6d1c; border-radius: 6px; padding: 0.4rem 0.9rem; cursor: pointer; }
.btn-link { background: none; border: none; color: #a33; cursor: pointer; }
.alert-error { background: #fdecec; border: 1px solid #e5a0a0; color: #8f1d1d; border-radius: 6px; padding: 0.6rem; }
.lines { margin: 0; padding-inline-start: 1.2rem; }
  `,
  host: { dir: 'rtl' },
})
export class ProductFormComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  readonly families = signal<CatalogFamily[]>([]);
  readonly brands = signal<CatalogBrand[]>([]);
  readonly categories = signal<CatalogCategory[]>([]);
  readonly selectedBrandId = signal('');
  readonly categoryId = signal('');
  readonly familyMode = signal<'existing' | 'new'>('existing');
  readonly familyId = signal('');
  readonly newFamilyCode = signal('');
  readonly newFamilyName = signal('');
  readonly designCode = signal('');
  readonly designName = signal('');
  readonly designWeight = signal('');
  readonly designFineness = signal('');
  readonly designDesc = signal('');
  readonly skuCode = signal('');
  readonly barcode = signal('');
  readonly skuDesc = signal('');
  readonly variants = signal<Array<{ attributeKey: string; attributeValue: string }>>([]);
  readonly saving = signal(false);
  readonly cancelOpen = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.loadFamilies();
    void this.loadBrandsCategories();
  }

  /** برندها و دسته‌بندی‌های قابل انتخاب برای محصول جدید. */
  brandCategories(): CatalogCategory[] {
    const brandId = this.selectedBrandId();
    if (brandId.length === 0) return [];
    return this.categories().filter((c) => c.brandId === brandId);
  }

  async loadFamilies(): Promise<void> {
    try {
      this.families.set(await this.api.listFamilies());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری خانواده‌ها');
    }
  }

  async loadBrandsCategories(): Promise<void> {
    try {
      const [brands, categories] = await Promise.all([this.api.listBrands(), this.api.listCategories()]);
      this.brands.set(brands);
      this.categories.set(categories);
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری برندها');
    }
  }

  addVariant(key: string, value: string): void {
    if (key.trim().length === 0 || value.trim().length === 0) {
      return;
    }
    this.variants.update((prev) => prev.concat([{ attributeKey: key.trim(), attributeValue: value.trim() }]));
  }

  removeVariant(key: string, value: string): void {
    this.variants.update((prev) => prev.filter((v) => v.attributeKey !== key || v.attributeValue !== value));
  }

  private isDirty(): boolean {
    return this.familyId().length > 0
      || this.newFamilyCode().length > 0
      || this.newFamilyName().length > 0
      || this.designCode().length > 0
      || this.designName().length > 0
      || this.skuCode().length > 0
      || this.categoryId().length > 0
      || this.variants().length > 0;
  }

  onCancel(): void {
    if (this.isDirty()) {
      this.cancelOpen.set(true);
      return;
    }
    void this.router.navigate(['/products']);
  }

  confirmCancel(): void {
    this.cancelOpen.set(false);
    void this.router.navigate(['/products']);
  }

  async submit(): Promise<void> {
    this.error.set(null);
    let familyId = this.familyId();
    if (this.familyMode() === 'new') {
      if (this.newFamilyCode().trim().length === 0 || this.newFamilyName().trim().length < 2) {
        this.error.set('کد و نام (دست‌کم ۲ حرف) خانواده جدید الزامی‌اند.');
        return;
      }
    } else if (familyId.length === 0) {
      this.error.set('یک خانواده انتخاب کنید یا خانواده جدید بسازید.');
      return;
    }
    if (this.designCode().trim().length === 0 || this.designName().trim().length < 2) {
      this.error.set('کد و نام (دست‌کم ۲ حرف) طرح الزامی‌اند.');
      return;
    }
    if (this.skuCode().trim().length === 0) {
      this.error.set('کد SKU الزامی است.');
      return;
    }
    if (this.categoryId().length === 0) {
      this.error.set('دسته‌بندی محصول الزامی است.');
      return;
    }
    const finenessRaw = this.designFineness().trim();
    const fineness = finenessRaw.length > 0 ? Number(finenessRaw) : 750;
    if (!Number.isInteger(fineness) || fineness < 1 || fineness > 1000) {
      this.error.set('عیار باید عدد صحیح ۱ تا ۱۰۰۰ باشد.');
      return;
    }
    this.saving.set(true);
    try {
      if (this.familyMode() === 'new') {
        const created = await this.api.createFamily({ code: this.newFamilyCode().trim(), name: this.newFamilyName().trim() });
        familyId = created.id;
      }
      const weightRaw = this.designWeight().trim();
      const descRaw = this.designDesc().trim();
      const skuDescRaw = this.skuDesc().trim();
      const barcodeRaw = this.barcode().trim();
      const design = await this.api.createDesign({
        familyId: familyId,
        code: this.designCode().trim(),
        name: this.designName().trim(),
        ...(descRaw.length > 0 ? { description: descRaw } : {}),
        ...(weightRaw.length > 0 ? { defaultWeightG: weightRaw } : {}),
        defaultFineness: fineness,
      });
      const sku = await this.api.createSku({
        designId: design.id,
        categoryId: this.categoryId(),
        skuCode: this.skuCode().trim(),
        ...(barcodeRaw.length > 0 ? { barcode: barcodeRaw } : {}),
        ...(skuDescRaw.length > 0 ? { description: skuDescRaw } : {}),
      });
      for (const v of this.variants()) {
        await this.api.addVariant(sku.id, v);
      }
      this.toast.success('محصول با موفقیت ثبت شد.');
      await this.router.navigate(['/products', sku.id]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'خطای ثبت محصول';
      this.error.set(message);
      this.toast.error(message);
    } finally {
      this.saving.set(false);
    }
  }
}
