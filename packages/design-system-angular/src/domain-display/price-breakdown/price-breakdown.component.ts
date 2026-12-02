import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { formatRial } from '@jip/formatting';
import { tokens } from '../../foundations/tokens';

interface PriceRow {
  label: string;
  amount: number;
}

/**
 * jip-price-breakdown — Price breakdown table.
 *
 * Features: price, weight, purity, final amount.
 * No domain calculation — display only.
 */
@Component({
  selector: 'jip-price-breakdown',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './price-breakdown.component.html',
  styleUrl: './price-breakdown.component.scss',
})
export class PriceBreakdownComponent {
  readonly rows = input<PriceRow[]>([]);
  readonly finalAmount = input<number>(0);
  readonly finalLabel = input<string>('مبلغ نهایی');

  readonly breakdownClasses = computed(() => ['jip-price-breakdown']);
  readonly formattedFinal = computed(() => formatRial(this.finalAmount()));
}