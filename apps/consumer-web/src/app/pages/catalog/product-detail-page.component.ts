import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { formatKarat, formatWeight } from '@jip/formatting';
import {
  ButtonComponent,
  TextComponent,
  StackComponent,
  SurfaceComponent,
  AlertComponent,
  TableComponent,
} from '@jip/design-system-angular';
import type { TableColumn } from '@jip/design-system-angular';
import { CatalogPublicApiService } from '../../core/catalog-public-api.service';
import type { PublicCatalogView, PublicProductImage } from '../../core/catalog-public-api.service';

/** جزئیات محصول عمومی — فقط فیلدهای عمومی (بدون قیمت خصوصی یا هزینه تمام‌شده). */
@Component({
  selector: 'app-product-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink, ButtonComponent, TextComponent, StackComponent, SurfaceComponent, AlertComponent, TableComponent],
  templateUrl: './product-detail-page.component.html',
  styleUrl: './product-detail-page.component.scss',
  host: { dir: 'rtl' },
})
export class ProductDetailPageComponent implements OnInit {
  private readonly api = inject(CatalogPublicApiService);
  private readonly route = inject(ActivatedRoute);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly item = signal<PublicCatalogView | null>(null);
  readonly images = signal<PublicProductImage[]>([]);
  readonly selectedImage = signal(0);
  readonly specColumns: TableColumn[] = [
    { key: 'label', label: 'ویژگی' },
    { key: 'value', label: 'مقدار' },
  ];
  /** همان ردیف‌های شرطی جدول مشخصات: هر ردیف فقط وقتی مقدارش موجود است نمایش داده می‌شود. */
  readonly specRows = computed(() => {
    const it = this.item();
    if (it === null) return [];
    const rows: Array<{ label: string; value: string }> = [];
    if (it.familyName ?? it.familyId) rows.push({ label: 'دسته', value: it.familyName ?? it.familyId ?? '—' });
    if (it.brandName) rows.push({ label: 'برند', value: it.brandName });
    if (it.categoryName) rows.push({ label: 'دسته‌بندی', value: it.categoryName });
    rows.push({ label: 'وزن', value: this.weightLabel() });
    rows.push({ label: 'عیار', value: this.finenessLabel() });
    return rows;
  });

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  weightLabel(): string {
    const raw = this.item()?.weightG;
    if (raw === undefined) {
      return '—';
    }
    const num = Number(raw);
    try {
      return Number.isFinite(num) ? formatWeight(num) : raw + ' گرم';
    } catch {
      return raw + ' گرم';
    }
  }

  finenessLabel(): string {
    const value = this.item()?.fineness;
    if (value === undefined) {
      return '—';
    }
    try {
      return formatKarat(value);
    } catch {
      return String(value);
    }
  }

  imageUrl(image: PublicProductImage): string {
    return this.api.publicImageUrl(image.contentUrl);
  }

  selectImage(index: number): void {
    this.selectedImage.set(index);
  }

  /** در مسیر /catalog/:sku فعال می‌شود؛ sku از پارامتر مسیر خوانده می‌شود. */
  async load(): Promise<void> {
    const sku = this.route.snapshot.paramMap.get('sku');
    if (sku === null) {
      this.error.set('شناسه محصول مشخص نیست.');
      return;
    }
    if (sku.length === 0) {
      this.error.set('شناسه محصول مشخص نیست.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      const result = await this.api.search({ q: sku, limit: 1 });
      const found = result.items.length > 0 ? result.items[0] : null;
      if (found === null) {
        this.error.set('محصول یافت نشد.');
        return;
      }
      if (found === undefined) {
        this.error.set('محصول یافت نشد.');
        return;
      }
      this.item.set(found);
      if (found.skuId !== undefined) {
        try {
          this.images.set(await this.api.listPublicImages(found.skuId));
        } catch {
          this.images.set([]);
        }
      }
    } catch {
      this.error.set('خطا در دریافت محصول؛ بعدا تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }
}
