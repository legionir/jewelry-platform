import { Component, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { formatDateJalali } from '@jip/formatting';
import { BadgeComponent, ButtonComponent, AlertComponent, SelectComponent, InputComponent, TableComponent } from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { KarigarProfile, OperationType, RateUnit } from '../../core/production-api.service';
import { KARIGAR_TYPE_LABEL, OPERATION_TYPE_OPTIONS, RATE_UNIT_OPTIONS, OPERATION_TYPE_LABEL } from '../status-labels';

@Component({
  selector: 'app-karigar-detail',
  standalone: true,
  imports: [CommonModule, RouterLink, BadgeComponent, ButtonComponent, AlertComponent, SelectComponent, InputComponent, TableComponent],
  templateUrl: './karigar-detail.component.html',
  styleUrl: './karigar-detail.component.scss',
})
export class KarigarDetailComponent {
  private readonly api = inject(ProductionApiService);
  private readonly route = inject(ActivatedRoute);

  readonly karigar = signal<KarigarProfile | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly working = signal(false);

  readonly operationType = signal('');
  readonly amount = signal('');
  readonly unit = signal('piece');
  readonly effectiveFrom = signal(new Date().toISOString().slice(0, 10));

  readonly typeLabel = computed(() => (this.karigar() ? KARIGAR_TYPE_LABEL[this.karigar()!.type] : ''));

  readonly rateColumns = [
    { key: 'operationType', label: 'عملیات' },
    { key: 'amount', label: 'مبلغ' },
    { key: 'unit', label: 'واحد' },
    { key: 'effectiveFrom', label: 'از تاریخ' },
  ];

  readonly rateRows = computed(() =>
    (this.karigar()?.rates ?? []).map((r) => ({
      operationType: OPERATION_TYPE_LABEL[r.operationType] ?? r.operationType,
      amount: r.amount,
      unit: r.unit,
      effectiveFrom: formatDateJalali(r.effectiveFrom),
    })),
  );

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    this.loading.set(true);
    try {
      this.karigar.set(await this.api.getKarigar(id));
    } catch {
      this.error.set('خطا در بارگذاری پروفایل.');
    } finally {
      this.loading.set(false);
    }
  }

  async addRate(): Promise<void> {
    const k = this.karigar();
    if (!k) return;
    if (!this.operationType() || !this.amount().trim()) {
      this.error.set('نوع عملیات و مبلغ الزامی هستند.');
      return;
    }
    this.working.set(true);
    this.error.set(null);
    try {
      this.karigar.set(
        await this.api.setKarigarRate(k.id, {
          operationType: this.operationType() as OperationType,
          amount: this.amount().trim(),
          unit: this.unit() as RateUnit,
          effectiveFrom: this.effectiveFrom(),
        }),
      );
      this.amount.set('');
    } catch {
      this.error.set('ثبت نرخ اجرت ناموفق بود.');
    } finally {
      this.working.set(false);
    }
  }

  protected readonly formatDateJalali = formatDateJalali;
  protected readonly OPERATION_TYPE_OPTIONS = OPERATION_TYPE_OPTIONS;
  protected readonly RATE_UNIT_OPTIONS = RATE_UNIT_OPTIONS;
}
