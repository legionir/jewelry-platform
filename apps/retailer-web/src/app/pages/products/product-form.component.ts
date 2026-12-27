import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  AlertComponent,
  ButtonComponent,
  CardComponent,
  ConfirmDialogComponent,
  FormRowComponent,
  InputComponent,
  PageHeaderComponent,
  SelectComponent,
  ToastService,
} from '@jip/design-system-angular';
import { RetailerApiService } from '../../core/retailer-api.service';
import type { CatalogBrand, CatalogCategory, CatalogFamily } from '../../core/retailer-api.service';

/**
 * فرم ثبت محصول جدید: خانواده (موجود/جدید) ← طرح ← واحد فروش + واریانت‌ها.
 * ایجاد زنجیره‌ای در یک گام انجام می‌شود تا محصول بلافاصله جزئیات داشته باشد.
 */
@Component({
  selector: 'app-product-form',
  standalone: true,
  imports: [
    RouterLink,
    AlertComponent,
    ButtonComponent,
    CardComponent,
    ConfirmDialogComponent,
    FormRowComponent,
    InputComponent,
    PageHeaderComponent,
    SelectComponent,
  ],
  template: `
    <section class="page" dir="rtl">
      <div class="row-links">
        <a class="link back-link" routerLink="/products">← بازگشت به فهرست</a>
        <a class="link" routerLink="/products/brands">مدیریت برندها و دسته‌بندی‌ها</a>
      </div>

      <jip-page-header
        [level]="1"
        title="محصول جدید"
        subtitle="خانواده، طرح و واحد فروش را در یک گام ثبت کنید؛ سپس تصویر و جزئیات را در صفحه محصول تکمیل کنید."
      ></jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
      }

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">خانواده</h2>
        </div>
        <jip-form-row>
          <jip-select label="حالت" name="familyMode" [options]="familyModeOptions" [value]="familyMode()" (valueChange)="setFamilyMode($event)"></jip-select>
          @if (familyMode() === 'existing') {
            <jip-select label="خانواده" name="familyId" [options]="familyOptions()" [value]="familyId()" (valueChange)="familyId.set($event)"></jip-select>
          } @else {
            <jip-input label="کد خانواده" name="newFamilyCode" placeholder="rings" [value]="newFamilyCode()" (valueChange)="newFamilyCode.set($event)"></jip-input>
            <jip-input label="نام خانواده" name="newFamilyName" placeholder="انگشتر" [value]="newFamilyName()" (valueChange)="newFamilyName.set($event)"></jip-input>
          }
        </jip-form-row>
      </jip-card>

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">طرح</h2>
        </div>
        <jip-form-row>
          <jip-input label="کد طرح" name="designCode" placeholder="ring-101" [value]="designCode()" (valueChange)="designCode.set($event)"></jip-input>
          <jip-input label="نام طرح" name="designName" placeholder="انگشتر نگین‌دار" [value]="designName()" (valueChange)="designName.set($event)"></jip-input>
        </jip-form-row>
        <jip-form-row>
          <jip-input label="وزن پیش‌فرض (گرم)" name="designWeight" placeholder="5.2" inputmode="decimal" [value]="designWeight()" (valueChange)="designWeight.set($event)"></jip-input>
          <jip-input label="عیار (۱ تا ۱۰۰۰)" name="designFineness" placeholder="750" inputmode="numeric" [value]="designFineness()" (valueChange)="designFineness.set($event)"></jip-input>
          <jip-input label="توضیح طرح" name="designDesc" placeholder="توضیح اختیاری" [value]="designDesc()" (valueChange)="designDesc.set($event)"></jip-input>
        </jip-form-row>
      </jip-card>

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">برند و دسته‌بندی</h2>
        </div>
        <jip-form-row>
          <jip-select label="برند" name="selectedBrandId" [options]="brandOptions()" [value]="selectedBrandId()" (valueChange)="onBrandChange($event)"></jip-select>
          @if (selectedBrandId().length > 0) {
            <jip-select label="دسته‌بندی" name="categoryId" [options]="categoryOptions()" [value]="categoryId()" (valueChange)="categoryId.set($event)"></jip-select>
          }
          <a class="link" routerLink="/products/brands">مدیریت برندها و دسته‌بندی‌ها</a>
        </jip-form-row>
      </jip-card>

      <jip-card padding="lg">
        <div class="section-head">
          <h2 class="section-title">واحد فروش</h2>
        </div>
        <jip-form-row>
          <jip-input label="کد SKU" name="skuCode" placeholder="RNG-101-A" [value]="skuCode()" (valueChange)="skuCode.set($event)"></jip-input>
          <jip-input label="بارکد" name="barcode" placeholder="اختیاری" [value]="barcode()" (valueChange)="barcode.set($event)"></jip-input>
          <jip-input label="توضیح" name="skuDesc" placeholder="اختیاری" [value]="skuDesc()" (valueChange)="skuDesc.set($event)"></jip-input>
        </jip-form-row>
        <jip-form-row>
          <jip-input label="ویژگی واریانت" name="vkey" placeholder="size" [value]="variantKey()" (valueChange)="variantKey.set($event)"></jip-input>
          <jip-input label="مقدار" name="vval" placeholder="54" [value]="variantValue()" (valueChange)="variantValue.set($event)"></jip-input>
          <jip-button variant="secondary" (clicked)="addVariantDraft()">افزودن واریانت</jip-button>
        </jip-form-row>
        @if (variants().length > 0) {
          <ul class="lines">
            @for (v of variants(); track v.attributeKey + '=' + v.attributeValue) {
              <li>
                {{ v.attributeKey }}: {{ v.attributeValue }}
                <jip-button variant="ghost" size="sm" (clicked)="removeVariant(v.attributeKey, v.attributeValue)">حذف</jip-button>
              </li>
            }
          </ul>
        }
      </jip-card>

      <jip-card padding="lg">
        <jip-form-row>
          <jip-button variant="primary" [disabled]="saving()" (clicked)="submit()">
            {{ saving() ? 'در حال ثبت…' : 'ذخیره و ادامه' }}
          </jip-button>
          <jip-button variant="secondary" (clicked)="onCancel()">انصراف</jip-button>
        </jip-form-row>
      </jip-card>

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
  readonly variantKey = signal('');
  readonly variantValue = signal('');

  readonly familyModeOptions = [
    { value: 'existing', label: 'انتخاب از موجود' },
    { value: 'new', label: 'خانواده جدید' },
  ];
  readonly familyOptions = computed(() => {
    const options = [{ value: '', label: '— انتخاب —' }];
    for (const f of this.families()) {
      options.push({ value: f.id, label: f.name + ' (' + f.code + ')' });
    }
    return options;
  });
  readonly brandOptions = computed(() => {
    const options = [{ value: '', label: '— انتخاب —' }];
    for (const b of this.brands()) {
      options.push({ value: b.id, label: b.name + ' (' + b.code + ')' });
    }
    return options;
  });
  readonly categoryOptions = computed(() =>
    this.brandCategories().map((c) => ({
      value: c.id,
      label: c.name + ' (' + c.code + ')',
    })),
  );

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

  setFamilyMode(mode: string): void {
    this.familyMode.set(mode === 'new' ? 'new' : 'existing');
  }

  onBrandChange(brandId: string): void {
    this.selectedBrandId.set(brandId);
    this.categoryId.set('');
  }

  addVariantDraft(): void {
    this.addVariant(this.variantKey(), this.variantValue());
    this.variantKey.set('');
    this.variantValue.set('');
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
        const created = await this.api.createFamily({
          code: this.newFamilyCode().trim(),
          name: this.newFamilyName().trim(),
        });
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
