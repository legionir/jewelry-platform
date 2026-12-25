import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  AlertComponent,
  ButtonComponent,
  CardComponent,
  StatCardComponent,
  PageHeaderComponent,
  SkeletonComponent,
  SpinnerComponent,
  TableComponent,
  TextComponent,
} from '@jip/design-system-angular';
import { CatalogPublicApiService } from '../core/catalog-public-api.service';
import { DiscoveryApiService } from '../core/discovery-api.service';

type ProductRow = {
  sku: string;
  name: string;
  family: string;
};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [AlertComponent, ButtonComponent, CardComponent, StatCardComponent, PageHeaderComponent, SkeletonComponent, SpinnerComponent, TableComponent, TextComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  host: { dir: 'rtl' },
})
export class DashboardComponent {
  private readonly catalog = inject(CatalogPublicApiService);
  private readonly discovery = inject(DiscoveryApiService);
  private readonly router = inject(Router);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly productTotal = signal(0);
  readonly sellerTotal = signal(0);
  readonly favoriteTotal = signal(0);
  readonly recent = signal<ProductRow[]>([]);

  readonly columns = [
    { key: 'name', label: 'نام' },
    { key: 'sku', label: 'SKU' },
    { key: 'family', label: 'دسته' },
  ];

  readonly hasRecent = computed(() => this.recent().length > 0);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [products, sellers, favorites] = await Promise.all([
        this.catalog.search({ limit: 6, offset: 0 }),
        this.discovery.searchSellers({ limit: 1 }),
        this.discovery.listFavorites(),
      ]);
      this.productTotal.set(products.total);
      this.sellerTotal.set(sellers.total);
      this.favoriteTotal.set(favorites.length);
      this.recent.set(
        products.items.slice(0, 5).map((p) => ({
          sku: p.sku,
          name: p.name,
          family: p.familyName ?? p.familyId ?? '—',
        })),
      );
    } catch {
      this.error.set('خطا در بارگذاری داشبورد؛ اتصال را بررسی کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  go(path: string): void {
    void this.router.navigate([path]);
  }
}
