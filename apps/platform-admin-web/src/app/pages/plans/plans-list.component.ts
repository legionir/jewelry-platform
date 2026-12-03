import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { formatRial } from '@jip/formatting';
import { TableComponent } from '@jip/design-system-angular';
import { BadgeComponent } from '@jip/design-system-angular';
import { ButtonComponent } from '@jip/design-system-angular';
import { AlertComponent } from '@jip/design-system-angular';
import { BillingApiService, Plan } from '../../../core/billing-api.service';

@Component({
  selector: 'app-plans-list',
  standalone: true,
  imports: [CommonModule, RouterLink, TableComponent, BadgeComponent, ButtonComponent, AlertComponent],
  templateUrl: './plans-list.component.html',
  styleUrl: './plans-list.component.scss',
  host: { dir: 'rtl' },
})
export class PlansListComponent {
  private readonly api = inject(BillingApiService);

  readonly plans = signal<Plan[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly columns = [
    { key: 'code', label: 'کد', align: 'start' as const },
    { key: 'name', label: 'نام', align: 'start' as const },
    { key: 'priceRial', label: 'قیمت (ریال)', align: 'end' as const },
    { key: 'billingCycle', label: 'دوره', align: 'center' as const },
    { key: 'status', label: 'وضعیت', align: 'center' as const },
  ];

  readonly tableRows = computed(() =>
    this.plans().map((p) => ({
      code: p.code,
      name: p.name,
      priceRial: formatRial(p.priceRial),
      billingCycle: p.billingCycle === 'monthly' ? 'ماهانه' : 'سالانه',
      status: p.isActive ? 'فعال' : 'غیرفعال',
    }))
  );

  async ngOnInit(): Promise<void> {
    try {
      const data = await firstValueFrom(this.api.listPlans());
      this.plans(data ?? []);
    } catch {
      this.error('خطا در بارگذاری لیست پلن‌ها');
    } finally {
      this.loading(false);
    }
  }

  trackById = (_: number, item: Plan): string => item.id;

  onCreate(): void {
    // navigation handled by routerLink in template
  }
}
