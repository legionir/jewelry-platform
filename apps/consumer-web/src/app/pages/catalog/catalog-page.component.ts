import { Component, inject, signal, computed } from '@angular/core';
import type { OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  PageHeaderComponent,
  ButtonComponent,
  InputComponent,
  SelectComponent,
  TextComponent,
  StackComponent,
  SurfaceComponent,
  AlertComponent,
  FormRowComponent,
} from '@jip/design-system-angular';
import { formatKarat, formatWeight } from '@jip/formatting';
import { CatalogPublicApiService } from '../../core/catalog-public-api.service';
import type { PublicCatalogView } from '../../core/catalog-public-api.service';

/** صفحه کاتالوگ عمومی — تنها داده عمومی را نشان می‌دهد (بدون فیلد خصوصی). */
@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [ PageHeaderComponent, CommonModule, RouterLink, ButtonComponent, InputComponent, SelectComponent, TextComponent, StackComponent, SurfaceComponent, AlertComponent, FormRowComponent ],
  templateUrl: './catalog-page.component.html',
  host: { dir: 'rtl' },
})
export class CatalogPageComponent implements OnInit {
  private readonly api = inject(CatalogPublicApiService);

  readonly q = signal('');
  readonly familyId = signal('');
  readonly page = signal(0);
  readonly limit = 12;

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly items = signal<PublicCatalogView[]>([]);
  readonly total = signal(0);
  readonly familyOptions = [
    { id: '', label: 'همه دسته‌ها' },
    { id: 'rings', label: 'انگشتر' },
    { id: 'necklaces', label: 'گردنبند' },
    { id: 'earrings', label: 'گوشواره' },
    { id: 'bracelets', label: 'دستبند' },
    { id: 'sets', label: 'ست' },
  ];

  readonly familySelectOptions = this.familyOptions.map((opt) => ({ value: opt.id, label: opt.label }));

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.limit)));

  /** برچسب مشخصات کارت: وزن و عیار (فقط عمومی). */
  specLabel(item: PublicCatalogView): string {
    const parts: string[] = [];
    if (item.weightG !== undefined) {
      const num = Number(item.weightG);
      try {
        parts.push(Number.isFinite(num) ? formatWeight(num) : item.weightG + ' گرم');
      } catch {
        parts.push(item.weightG + ' گرم');
      }
    }
    if (item.fineness !== undefined) {
      try {
        parts.push(formatKarat(item.fineness));
      } catch {
        parts.push(String(item.fineness));
      }
    }
    return parts.join(' • ');
  }

  async search(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const fam = this.familyId();
      const result = await this.api.search({
        q: this.q(),
        ...(fam === '' ? {} : { familyId: fam }),
        limit: this.limit,
        offset: this.page() * this.limit,
      });
      this.items.set(result.items);
      this.total.set(result.total);
      void this.attachThumbnails(result.items);
    } catch {
      this.error.set('خطا در دریافت کاتالوگ؛ بعدا تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  /** تصویر بندانگشتی هر کارت: نخستین تصویر عمومی محصول (ناموفق بودن نادیده گرفته می‌شود). */
  private async attachThumbnails(views: PublicCatalogView[]): Promise<void> {
    const targets = views.filter((v) => v.skuId !== undefined && v.imageUrl === undefined);
    await Promise.all(targets.map(async (view) => {
      try {
        const images = await this.api.listPublicImages(view.skuId as string);
        if (images.length > 0) {
          this.items.update((prev) =>
            prev.map((entry) =>
              entry.sku === view.sku
                ? { ...entry, imageUrl: this.api.publicImageUrl(images[0].contentUrl) }
                : entry,
            ),
          );
        }
      } catch {
        // بدون تصویر هم کارت نمایش داده می‌شود
      }
    }));
  }

  async ngOnInit(): Promise<void> {
    await this.search();
  }

  onSearchInput(value: string): void {
    this.q.set(value);
  }

  /** ارسال جست‌وجو از دکمه: صفحه به اول برمی‌گردد و سپس جست‌وجو انجام می‌شود. */
  onSearchSubmit(): void {
    this.page.set(0);
    void this.search();
  }

  onFamilyChange(value: string): void {
    this.familyId.set(value);
    this.page.set(0);
    void this.search();
  }

  nextPage(): void {
    if (this.page() + 1 < this.totalPages()) {
      this.page.set(this.page() + 1);
      void this.search();
    }
  }

  prevPage(): void {
    if (this.page() > 0) {
      this.page.set(this.page() - 1);
      void this.search();
    }
  }
}