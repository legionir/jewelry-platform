import { Component, inject, signal } from '@angular/core';
import type { OnInit } from '@angular/core';
import { Router } from '@angular/router';
import type { TableColumn } from '@jip/design-system-angular';
import {
  AlertComponent,
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  EmptyStateComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  TableCellDirective,
  TableComponent,
} from '@jip/design-system-angular';
import { formatRial } from '@jip/formatting';
import { BillingApiService } from '../../core/billing-api.service';
import type { Plan } from '../../core/billing-api.service';
import { billingCycleLabel, planStatusMeta } from '../status-labels';

/** فهرست پلن‌های اشتراک + ساخت پلن جدید. */
@Component({
  selector: 'app-plans-list',
  standalone: true,
  imports: [
    AlertComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    EmptyStateComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    TableCellDirective,
    TableComponent,
  ],
  templateUrl: './plans-list.component.html',
  host: { dir: 'rtl' },
})
export class PlansListComponent implements OnInit {
  private readonly api = inject(BillingApiService);
  private readonly router = inject(Router);

  readonly columns: TableColumn[] = [
    { key: 'code', label: 'کد' },
    { key: 'name', label: 'نام' },
    { key: 'price', label: 'قیمت (ریال)' },
    { key: 'cycle', label: 'دوره' },
    { key: 'status', label: 'وضعیت' },
    { key: 'actions', label: 'عملیات' },
  ];
  readonly plans = signal<Plan[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.refresh();
  }

  goNew(): void {
    void this.router.navigate(['/plans/new']);
  }

  goEdit(id: string): void {
    void this.router.navigate(['/plans', id, 'edit']);
  }

  price(priceRial: number): string {
    return formatRial(priceRial);
  }

  cycleLabel(cycle: string): string {
    return billingCycleLabel(cycle);
  }

  status(isActive: boolean) {
    return planStatusMeta(isActive);
  }

  async refresh(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.plans.set(await this.api.listPlans());
    } catch (err) {
      this.error.set(err instanceof Error ? err.message : 'خطای بارگذاری');
    } finally {
      this.loading.set(false);
    }
  }
}
