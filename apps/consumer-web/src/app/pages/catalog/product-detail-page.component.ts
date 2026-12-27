import { Component, computed, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { formatKarat, formatWeight } from '@jip/formatting';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  StackComponent,
} from '@jip/design-system-angular';
import { CatalogPublicApiService } from '../../core/catalog-public-api.service';
import type { PublicCatalogView, PublicProductImage } from '../../core/catalog-public-api.service';
import { DiscoveryApiService } from '../../core/discovery-api.service';

/** جزئیات محصول عمومی — فقط فیلدهای عمومی (بدون قیمت خصوصی یا هزینه تمام‌شده). */
@Component({
  selector: 'app-product-detail-page',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    RouterLink,
    StackComponent,
  ],
  templateUrl: './product-detail-page.component.html',
  host: { dir: 'rtl' },
})
export class ProductDetailPageComponent implements OnInit {
  private readonly api = inject(CatalogPublicApiService);
  private readonly discovery = inject(DiscoveryApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly favBusy = signal(false);
  readonly item = signal<PublicCatalogView | null>(null);
  readonly images = signal<PublicProductImage[]>([]);
  readonly selectedImage = signal(0);

  /** ردیف‌های مشخصات: برند و دسته‌بندی به‌صورت چیپ نمایش داده می‌شوند و بقیه در جدول مشخصات می‌آیند. */
  readonly specRows = computed(() => {
    const it = this.item();
    if (it === null) return [];
    const rows: Array<{ label: string; value: string }> = [];
    if (it.familyName ?? it.familyId) rows.push({ label: 'دسته', value: it.familyName ?? it.familyId ?? '—' });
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

  async addFavorite(): Promise<void> {
    const it = this.item();
    if (it === null) return;
    this.favBusy.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      await this.discovery.addFavorite('listing', it.sku);
      this.notice.set('به علاقه‌مندی‌ها اضافه شد.');
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای علاقه‌مندی');
    } finally {
      this.favBusy.set(false);
    }
  }

  goInquiry(): void {
    void this.router.navigate(['/inquiry']);
  }

  /** در مسیر /catalog/:sku فعال می‌شود؛ sku از پارامتر مسیر خوانده می‌شود. */
  async load(): Promise<void> {
    const sku = this.route.snapshot.paramMap.get('sku');
    if (sku === null || sku.length === 0) {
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
      this.item.set(found);
      this.selectedImage.set(0);
      if (found.skuId !== undefined) {
        try {
          this.images.set(await this.api.listPublicImages(found.skuId));
        } catch {
          this.images.set([]);
        }
      } else {
        this.images.set([]);
      }
    } catch {
      this.error.set('خطا در دریافت جزئیات محصول.');
    } finally {
      this.loading.set(false);
    }
  }
}
