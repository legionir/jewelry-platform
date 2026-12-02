import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { formatRial, formatToman } from '@jip/formatting';
import { tokens } from '../../foundations/tokens';

type MoneyUnit = 'rial' | 'toman';

/**
 * jip-money-display — Display-only money.
 *
 * Features: amount + unit (ریال/تومان), from @jip/formatting.
 * No domain calculation — display only.
 */
@Component({
  selector: 'jip-money-display',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './money-display.component.html',
  styleUrl: './money-display.component.scss',
})
export class MoneyDisplayComponent {
  readonly amount = input<number>(0);
  readonly unit = input<MoneyUnit>('rial');
  readonly showUnit = input(true);

  readonly moneyClasses = computed(() => ['jip-money-display', 'jip-money-display--' + this.unit()]);
  readonly formatted = computed(() => {
    const value = this.amount();
    return this.unit() === 'toman' ? formatToman(value) : formatRial(value);
  });
}