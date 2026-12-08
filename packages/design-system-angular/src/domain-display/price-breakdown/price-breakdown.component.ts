import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { formatRial } from '@jip/formatting';

export interface PriceRow {
  label: string;
  amount: number;
}

export interface PriceBreakdownComponents {
  metal?: number;
  stonesAndParts?: number;
  labor?: number;
  profit?: number;
  commission?: number;
  tax?: number;
  discount?: number;
}

const COMPONENT_LABELS: ReadonlyArray<{ key: keyof PriceBreakdownComponents; label: string }> = [
  { key: 'metal', label: 'فلز' },
  { key: 'stonesAndParts', label: 'سنگ و قطعات' },
  { key: 'labor', label: 'اجرت' },
  { key: 'profit', label: 'سود' },
  { key: 'commission', label: 'حق‌العمل' },
  { key: 'tax', label: 'مالیات' },
  { key: 'discount', label: 'تخفیف' },
];

/**
 * jip-price-breakdown — Price breakdown table.
 *
 * Displays canonical jewelry price components; accounting remains a domain responsibility.
 */
@Component({
  selector: 'jip-price-breakdown',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './price-breakdown.component.html',
  styleUrl: './price-breakdown.component.scss',
})
export class PriceBreakdownComponent {
  /** Custom display rows; their values do not participate in total calculation. */
  readonly rows = input<PriceRow[]>([]);
  /** Structured parts render in the documented order and derive the final amount. */
  readonly components = input<PriceBreakdownComponents | null>(null);
  readonly finalAmount = input<number>(0);
  readonly finalLabel = input<string>('مبلغ نهایی');

  readonly breakdownClasses = computed(() => ['jip-price-breakdown']);
  readonly displayRows = computed(() => {
    const components = this.components();
    if (!components) return this.rows();
    return COMPONENT_LABELS.flatMap(({ key, label }) => {
      const amount = components[key];
      if (amount === undefined) return [];
      return [{ label, amount: key === 'discount' ? -Math.abs(amount) : amount }];
    });
  });
  readonly resolvedFinalAmount = computed(() => {
    const components = this.components();
    if (!components) return this.finalAmount();
    return COMPONENT_LABELS.reduce((total, { key }) => {
      const amount = components[key] ?? 0;
      return total + (key === 'discount' ? -Math.abs(amount) : amount);
    }, 0);
  });
  readonly formattedFinal = computed(() => formatRial(this.resolvedFinalAmount()));

  formatAmount(amount: number): string {
    return formatRial(amount);
  }
}