import { Component, inject, signal, computed } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { formatDateJalali, formatRial } from '@jip/formatting';
import {
  PageHeaderComponent,
  BadgeComponent,
  ButtonComponent,
  AlertComponent,
  SelectComponent,
  InputComponent,
  TableComponent,
  CardComponent,
  FormRowComponent,
  LoadingStateComponent,
} from '@jip/design-system-angular';
import { ProductionApiService } from '../../core/production-api.service';
import type { KarigarProfile, OperationType, RateUnit } from '../../core/production-api.service';
import {
  KARIGAR_TYPE_LABEL,
  OPERATION_TYPE_OPTIONS,
  OPERATION_TYPE_LABEL,
  RATE_UNIT_LABEL,
  RATE_UNIT_OPTIONS,
} from '../status-labels';

@Component({
  selector: 'app-karigar-detail',
  standalone: true,
  imports: [
    PageHeaderComponent,
    RouterLink,
    BadgeComponent,
    ButtonComponent,
    AlertComponent,
    SelectComponent,
    InputComponent,
    TableComponent,
    CardComponent,
    FormRowComponent,
    LoadingStateComponent,
  ],
  templateUrl: './karigar-detail.component.html',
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
  readonly skillsLabel = computed(() => {
    const k = this.karigar();
    if (!k || k.skills.length === 0) return '—';
    return k.skills.map((s) => OPERATION_TYPE_LABEL[s] ?? s).join('، ');
  });

  readonly rateColumns = [
    { key: 'operationLabel', label: 'عملیات' },
    { key: 'amountLabel', label: 'مبلغ' },
    { key: 'unitLabel', label: 'واحد' },
    { key: 'effectiveFromLabel', label: 'از تاریخ' },
  ];

  readonly rateRows = computed(() =>
    (this.karigar()?.rates ?? []).map((r) => ({
      operationLabel: OPERATION_TYPE_LABEL[r.operationType] ?? r.operationType,
      amountLabel: this.money(r.amount),
      unitLabel: RATE_UNIT_LABEL[r.unit] ?? r.unit,
      effectiveFromLabel: formatDateJalali(r.effectiveFrom),
    })),
  );

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    void this.load(id);
  }

  async load(id: string): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.karigar.set(await this.api.getKarigar(id));
    } catch {
      this.error.set('خطا در بارگذاری پروفایل استادکار. لطفاً دوباره تلاش کنید.');
    } finally {
      this.loading.set(false);
    }
  }

  retry(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      void this.load(id);
    }
  }

  money(raw: string): string {
    try {
      return formatRial(raw);
    } catch {
      return raw;
    }
  }

  async addRate(): Promise<void> {
    const k = this.karigar();
    if (!k) return;
    if (!this.operationType() || !this.amount().trim() || !this.effectiveFrom().trim()) {
      this.error.set('نوع عملیات، مبلغ و تاریخ الزامی هستند.');
      return;
    }
    const parsed = new Date(this.effectiveFrom());
    if (Number.isNaN(parsed.getTime())) {
      this.error.set('تاریخ مؤثر معتبر نیست.');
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
          effectiveFrom: parsed.toISOString(),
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
