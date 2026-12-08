import { Component, inject, signal, computed } from '@angular/core';
import type { OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import {
  ButtonComponent,
  TextComponent,
  StackComponent,
  SurfaceComponent,
  AlertComponent,
} from '@jip/design-system-angular';
import { CatalogPublicApiService } from '../../core/catalog-public-api.service';
import type { PublicCatalogView } from '../../core/catalog-public-api.service';

/** صفحه کاتالوگ عمومی — تنها داده عمومی را نشان می‌دهد (بدون فیلد خصوصی). */
@Component({
  selector: 'app-catalog-page',
  standalone: true,
  imports: [CommonModule, RouterLink, ButtonComponent, TextComponent, StackComponent, SurfaceComponent, AlertComponent],
  templateUrl: './catalog-page.component.html',
  styleUrl: './catalog-page.component.scss',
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

  readonly totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.limit)));

  async search(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const fam = this.familyId();
      const result = await this.api.search({
        q: this.q(),
        familyId: fam === '' ? undefined : fam,
        limit: this.limit,
        offset: this.page() * this.limit,
      });
      this.items.set(result.items);
      this.total.set(result.total);
    } catch {
      this.error.set('خطا در دریافت کاتالوگ؛ بعدا تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  async ngOnInit(): Promise<void> {
    await this.search();
  }

  onSearchInput(value: string): void {
    this.q.set(value);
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