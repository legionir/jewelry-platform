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
import { formatKarat, formatWeight } from '@jip/formatting';
import { RetailerApiService } from '../../core/retailer-api.service';
import type {
  CatalogBrand,
  CatalogCategory,
  CatalogDesign,
  CatalogFamily,
  CatalogSku,
} from '../../core/retailer-api.service';

type TabKey = 'families' | 'designs' | 'skus';

/**
 * فهرست و مدیریت محصولات خرده‌فروش: خانواده‌ها، طرح‌ها و SKUها
 * (نمای خصوصی سازمان) + میانبر ثبت محصول جدید.
 */
@Component({
  selector: 'app-products-list',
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
        title="محصولات"
        subtitle="مدیریت خانواده‌ها، طرح‌ها و واحدهای فروش (نمای خصوصی سازمان)."
      >
        <jip-button variant="primary" routerLink="/products/new">ثبت محصول جدید</jip-button>
        <jip-button variant="secondary" routerLink="/products/brands">برندها و دسته‌بندی‌ها</jip-button>
      </jip-page-header>

      @if (error() !== null) {
        <jip-alert variant="danger" [message]="error() ?? ''"></jip-alert>
      }

      <div class="row" role="tablist">
        <jip-button variant="ghost" [active]="activeTab() === 'families'" (clicked)="setTab('families')">خانواده‌ها</jip-button>
        <jip-button variant="ghost" [active]="activeTab() === 'designs'" (clicked)="setTab('designs')">طرح‌ها</jip-button>
        <jip-button variant="ghost" [active]="activeTab() === 'skus'" (clicked)="setTab('skus')">واحدهای فروش</jip-button>
      </div>

      @if (loading()) {
        <jip-loading-state label="در حال بارگذاری محصولات…"></jip-loading-state>
      } @else if (activeTab() === 'families') {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">خانواده‌ها</h2>
            <jip-button variant="secondary" size="sm" [disabled]="loading()" (clicked)="refresh()">به‌روزرسانی</jip-button>
          </div>
          @if (familyRows().length === 0) {
            <jip-empty-state title="هنوز خانواده‌ای ثبت نشده است." description="از فرم پایین شروع کنید."></jip-empty-state>
          } @else {
            <jip-table [columns]="familyColumns" [rows]="familyRows()" emptyMessage="خانواده‌ای ثبت نشده است.">
              <ng-template jipCell="code" let-f><span class="mono">{{ f.code }}</span></ng-template>
              <ng-template jipCell="description" let-f>{{ f.description }}</ng-template>
              <ng-template jipCell="actions" let-f>
                <jip-button variant="ghost" size="sm" (clicked)="openDesignsForFamily(f.id)">مشاهده</jip-button>
              </ng-template>
            </jip-table>
          }
        </jip-card>
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">افزودن خانواده</h2>
          </div>
          <jip-form-row>
            <jip-input label="کد خانواده" name="fcode" placeholder="rings" [value]="familyCode()" (valueChange)="familyCode.set($event)"></jip-input>
            <jip-input label="نام خانواده" name="fname" placeholder="انگشتر" [value]="familyName()" (valueChange)="familyName.set($event)"></jip-input>
            <jip-input label="توضیح" name="fdesc" placeholder="توضیح اختیاری" [value]="familyDesc()" (valueChange)="familyDesc.set($event)"></jip-input>
            <jip-button variant="primary" [disabled]="creating()" (clicked)="createFamily(familyCode(), familyName(), familyDesc())">افزودن</jip-button>
          </jip-form-row>
        </jip-card>
      } @else if (activeTab() === 'designs') {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">طرح‌ها</h2>
            @if (selectedFamilyId() !== null) {
              <jip-button variant="ghost" size="sm" (clicked)="selectedFamilyId.set(null)">نمایش همه خانواده‌ها</jip-button>
            }
          </div>
          @if (designRows().length === 0) {
            <jip-empty-state title="طرحی ثبت نشده است." description="از فرم پایین طرح جدید بسازید."></jip-empty-state>
          } @else {
            <jip-table [columns]="designColumns" [rows]="designRows()" emptyMessage="طرحی ثبت نشده است.">
              <ng-template jipCell="actions" let-d>
                <jip-button variant="ghost" size="sm" (clicked)="openSkus(d.id)">مشاهده</jip-button>
              </ng-template>
            </jip-table>
          }
        </jip-card>
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">افزودن طرح</h2>
          </div>
          <jip-form-row>
            <jip-select
              label="خانواده"
              name="dfamily"
              [options]="familyOptions()"
              [value]="selectedFamilyId() ?? ''"
              (valueChange)="setFamilyFilter($event)"
            ></jip-select>
            <jip-input label="کد طرح" name="dcode" placeholder="ring-101" [value]="designCode()" (valueChange)="designCode.set($event)"></jip-input>
            <jip-input label="نام طرح" name="dname" placeholder="انگشتر نگین‌دار" [value]="designNameInput()" (valueChange)="designNameInput.set($event)"></jip-input>
            <jip-input label="وزن (گرم)" name="dweight" placeholder="5.2" inputmode="decimal" [value]="designWeight()" (valueChange)="designWeight.set($event)"></jip-input>
            <jip-input label="عیار" name="dfine" placeholder="750" inputmode="numeric" [value]="designFineness()" (valueChange)="designFineness.set($event)"></jip-input>
            <jip-button variant="primary" [disabled]="creating()" (clicked)="createDesign(designCode(), designNameInput(), designWeight(), designFineness())">افزودن</jip-button>
          </jip-form-row>
        </jip-card>
      } @else {
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">واحدهای فروش</h2>
          </div>
          <jip-form-row>
            <jip-select
              label="طرح"
              name="sdesign"
              [options]="designOptions()"
              [value]="selectedDesignId() ?? ''"
              (valueChange)="onDesignSelect($event)"
            ></jip-select>
          </jip-form-row>
          @if (selectedDesignId() === null) {
            <p class="muted">یک طرح انتخاب کنید تا واحدهای فروش آن نمایش داده شود.</p>
          } @else if (skuRows().length === 0) {
            <jip-empty-state title="SKU ثبت نشده است." description="از فرم پایین واحد فروش جدید بسازید."></jip-empty-state>
          } @else {
            <jip-table [columns]="skuColumns" [rows]="skuRows()" emptyMessage="SKU ثبت نشده است.">
              <ng-template jipCell="skuCode" let-s><span class="mono">{{ s.skuCode }}</span></ng-template>
              <ng-template jipCell="actions" let-s>
                <a class="link" [routerLink]="['/products', s.id]">مشاهده</a>
              </ng-template>
            </jip-table>
          }
        </jip-card>
        <jip-card padding="lg">
          <div class="section-head">
            <h2 class="section-title">افزودن واحد فروش</h2>
          </div>
          @if (selectedDesignId() === null) {
            <p class="muted">ابتدا یک طرح انتخاب کنید.</p>
          } @else {
            <jip-form-row>
              <jip-input label="کد SKU" name="scode" placeholder="RNG-101-A" [value]="skuCode()" (valueChange)="skuCode.set($event)"></jip-input>
              <jip-input label="بارکد" name="sbarcode" placeholder="626..." [value]="skuBarcode()" (valueChange)="skuBarcode.set($event)"></jip-input>
              <jip-select
                label="دسته‌بندی"
                name="scat"
                [options]="categoryOptions()"
                [value]="skuCategory()"
                (valueChange)="skuCategory.set($event)"
              ></jip-select>
              <jip-button variant="primary" [disabled]="creating()" (clicked)="createSku(skuCode(), skuBarcode(), skuCategory())">افزودن</jip-button>
            </jip-form-row>
          }
        </jip-card>
      }
    </section>
  `,
  host: { dir: 'rtl' },
})
export class ProductsListComponent implements OnInit {
  private readonly api = inject(RetailerApiService);
  private readonly toast = inject(ToastService);

  readonly activeTab = signal<TabKey>('families');
  readonly families = signal<CatalogFamily[]>([]);
  readonly designs = signal<CatalogDesign[]>([]);
  readonly skus = signal<CatalogSku[]>([]);
  readonly brands = signal<CatalogBrand[]>([]);
  readonly categories = signal<CatalogCategory[]>([]);
  readonly selectedFamilyId = signal<string | null>(null);
  readonly selectedDesignId = signal<string | null>(null);

  readonly familyCode = signal('');
  readonly familyName = signal('');
  readonly familyDesc = signal('');
  readonly designCode = signal('');
  readonly designNameInput = signal('');
  readonly designWeight = signal('');
  readonly designFineness = signal('');
  readonly skuCode = signal('');
  readonly skuBarcode = signal('');
  readonly skuCategory = signal('');

  readonly loading = signal(false);
  readonly creating = signal(false);
  readonly error = signal<string | null>(null);

  readonly familyColumns: TableColumn[] = [
    { key: 'code', label: 'کد' },
    { key: 'name', label: 'نام' },
    { key: 'description', label: 'توضیح' },
    { key: 'designCount', label: 'تعداد طرح‌ها' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly designColumns: TableColumn[] = [
    { key: 'familyLabel', label: 'خانواده' },
    { key: 'name', label: 'طرح' },
    { key: 'weightLabel', label: 'وزن' },
    { key: 'finenessLabel', label: 'عیار' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly skuColumns: TableColumn[] = [
    { key: 'designLabel', label: 'طرح' },
    { key: 'skuCode', label: 'SKU' },
    { key: 'categoryLabel', label: 'دسته‌بندی' },
    { key: 'weightLabel', label: 'وزن' },
    { key: 'finenessLabel', label: 'عیار' },
    { key: 'actions', label: 'عملیات' },
  ];

  readonly familyOptions = computed(() => {
    const options = [{ value: '', label: '— انتخاب —' }];
    for (const f of this.families()) {
      options.push({ value: f.id, label: f.name + ' (' + f.code + ')' });
    }
    return options;
  });

  readonly designOptions = computed(() => {
    const options = [{ value: '', label: '— انتخاب —' }];
    for (const d of this.designs()) {
      options.push({ value: d.id, label: d.name + ' (' + d.code + ')' });
    }
    return options;
  });

  readonly categoryOptions = computed(() =>
    this.categories().map((c) => ({
      value: c.id,
      label: c.name + ' (' + this.brandOfCategory(c.id) + ')',
    })),
  );

  readonly familyRows = computed(() =>
    this.families().map((f) => ({
      id: f.id,
      code: f.code,
      name: f.name,
      description: f.description.length > 0 ? f.description : '—',
      designCount: this.designCount(f.id),
    })),
  );

  readonly designRows = computed(() => {
    const familyId = this.selectedFamilyId();
    return this.designs()
      .filter((d) => familyId === null || d.familyId === familyId)
      .map((d) => ({
        id: d.id,
        name: d.name,
        familyLabel: this.familyNameById(d.familyId),
        weightLabel: this.weightLabel(d.defaultWeightG),
        finenessLabel: this.finenessLabel(d.defaultFineness),
      }));
  });

  readonly skuRows = computed(() =>
    this.skus().map((s) => {
      const design = this.designs().find((d) => d.id === s.designId);
      return {
        id: s.id,
        skuCode: s.skuCode,
        designLabel: design !== undefined ? design.name : '—',
        categoryLabel: this.categoryLabel(s.categoryId),
        weightLabel: design !== undefined ? this.weightLabel(design.defaultWeightG) : '—',
        finenessLabel: design !== undefined ? this.finenessLabel(design.defaultFineness) : '—',
      };
    }),
  );

  ngOnInit(): void {
    void this.refresh();
  }

  familyNameById(id: string): string {
    return this.families().find((f) => f.id === id)?.name ?? '—';
  }

  designCount(familyId: string): number {
    return this.designs().filter((d) => d.familyId === familyId).length;
  }

  categoryName(id: string): string {
    return this.categories().find((c) => c.id === id)?.name ?? '—';
  }

  brandOfCategory(id: string): string {
    const cat = this.categories().find((c) => c.id === id);
    if (cat === undefined) return '—';
    return this.brands().find((b) => b.id === cat.brandId)?.name ?? '—';
  }

  categoryLabel(id: string): string {
    const name = this.categoryName(id);
    if (name === '—') return name;
    return name + ' (' + this.brandOfCategory(id) + ')';
  }

  weightLabel(raw: string | undefined): string {
    const text = raw ?? '';
    const n = Number(text);
    if (text.length === 0 || !Number.isFinite(n)) return '—';
    try {
      return formatWeight(n);
    } catch {
      return text + ' گرم';
    }
  }

  finenessLabel(value: number | undefined): string {
    if (value === undefined || value === null) return '—';
    try {
      return formatKarat(value);
    } catch {
      return String(value);
    }
  }

  setTab(tab: TabKey): void {
    this.activeTab.set(tab);
    if (tab === 'skus' && this.selectedDesignId() === null && this.designs().length > 0) {
      const first = this.designs()[0];
      this.selectedDesignId.set(first.id);
      void this.loadSkus(first.id);
    }
  }

  setFamilyFilter(id: string): void {
    this.selectedFamilyId.set(id.length > 0 ? id : null);
  }

  openDesignsForFamily(id: string): void {
    this.selectedFamilyId.set(id);
    this.activeTab.set('designs');
  }

  openSkus(designId: string): void {
    this.selectedDesignId.set(designId);
    this.activeTab.set('skus');
    void this.loadSkus(designId);
  }

  onDesignSelect(id: string): void {
    this.selectedDesignId.set(id.length > 0 ? id : null);
    this.skus.set([]);
    if (id.length > 0) {
      void this.loadSkus(id);
    }
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [families, designs, brands, categories] = await Promise.all([
        this.api.listFamilies(),
        this.api.listDesigns(),
        this.api.listBrands(),
        this.api.listCategories(),
      ]);
      this.families.set(families);
      this.designs.set(designs);
      this.brands.set(brands);
      this.categories.set(categories);
      const designId = this.selectedDesignId();
      if (designId !== null) {
        this.skus.set(await this.api.listSkus(designId));
      }
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }

  async loadSkus(designId: string): Promise<void> {
    try {
      this.skus.set(await this.api.listSkus(designId));
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری SKUها');
    }
  }

  async createFamily(code: string, name: string, description: string): Promise<void> {
    if (code.trim().length === 0 || name.trim().length < 2) {
      this.error.set('کد و نام (دست‌کم ۲ حرف) خانواده الزامی‌اند.');
      return;
    }
    this.creating.set(true);
    this.error.set(null);
    try {
      const desc = description.trim();
      const created = await this.api.createFamily({
        code: code.trim(),
        name: name.trim(),
        ...(desc.length > 0 ? { description: desc } : {}),
      });
      this.families.update((prev) => prev.concat([created]));
      this.familyCode.set('');
      this.familyName.set('');
      this.familyDesc.set('');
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
      this.designCode.set('');
      this.designNameInput.set('');
      this.designWeight.set('');
      this.designFineness.set('');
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
      this.skuCode.set('');
      this.skuBarcode.set('');
      this.skuCategory.set('');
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
