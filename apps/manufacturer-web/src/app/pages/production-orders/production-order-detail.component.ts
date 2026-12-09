import { Component, inject, signal, computed } from '@angular/core';
import { RouterModule, ActivatedRoute, RouterLink } from '@angular/router';
import { formatDateJalali, formatNumber } from '@jip/formatting';
import { BadgeComponent, ButtonComponent, AlertComponent } from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { ProductionOrder } from '../../core/production-api.service';
import { PRODUCTION_ORDER_STATUS_LABEL, productionOrderStatusVariant, PRODUCTION_PRIORITY_LABEL } from '../status-labels';

@Component({
  selector: 'app-production-order-detail',
  standalone: true,
  imports: [RouterModule, RouterLink, BadgeComponent, ButtonComponent, AlertComponent],
  templateUrl: './production-order-detail.component.html',
  styleUrls: ['./production-order-detail.component.scss'],
  host: { dir: 'rtl' },
})
export class ProductionOrderDetailComponent {
  private readonly api = inject(ProductionApiService);
  private readonly route = inject(ActivatedRoute);

  readonly order = signal<ProductionOrder | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly releasing = signal(false);

  readonly statusLabel = computed(() => (this.order() ? PRODUCTION_ORDER_STATUS_LABEL[this.order()!.status] : ''));
  readonly statusVariant = computed(() => (this.order() ? productionOrderStatusVariant(this.order()!.status) : 'info'));
  readonly priorityLabel = computed(() => (this.order() ? PRODUCTION_PRIORITY_LABEL[this.order()!.priority] : ''));

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    this.loading.set(true);
    try {
      this.order.set(await this.api.getProductionOrder(id));
    } catch {
      this.error.set('خطا در بارگذاری دستور تولید.');
    } finally {
      this.loading.set(false);
    }
  }

  async release(): Promise<void> {
    const o = this.order();
    if (!o) return;
    this.releasing.set(true);
    this.error.set(null);
    try {
      this.order.set(await this.api.releaseProductionOrder(o.id));
    } catch {
      this.error.set('انتشار دستور تولید ناموفق بود.');
    } finally {
      this.releasing.set(false);
    }
  }

  protected readonly formatDateJalali = formatDateJalali;
  protected readonly formatNumber = formatNumber;
  protected readonly Number = Number;
}
