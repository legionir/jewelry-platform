import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  ButtonComponent,
  TextComponent,
  StackComponent,
  SurfaceComponent,
  AlertComponent,
} from '@jip/design-system-angular';
import { CatalogPublicApiService } from '../../core/catalog-public-api.service';
import type { PublicCatalogView } from '../../core/catalog-public-api.service';

/** جزئیات محصول عمومی — فقط فیلدهای عمومی (بدون قیمت خصوصی یا هزینه تمام‌شده). */
@Component({
  selector: 'app-product-detail-page',
  standalone: true,
  imports: [CommonModule, RouterLink, ButtonComponent, TextComponent, StackComponent, SurfaceComponent, AlertComponent],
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

  async ngOnInit(): Promise<void> {
    await this.load();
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
    } catch {
      this.error.set('خطا در دریافت محصول؛ بعدا تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }
}