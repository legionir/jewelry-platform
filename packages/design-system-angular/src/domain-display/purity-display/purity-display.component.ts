import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { formatFineness, formatKarat } from '@jip/formatting';
import { tokens } from '../../foundations/tokens';

type PurityScale = 'fineness' | 'karat';

/**
 * jip-purity-display — Display-only gold purity.
 *
 * Features: fineness/عیار, from @jip/formatting.
 * No domain calculation — display only.
 */
@Component({
  selector: 'jip-purity-display',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './purity-display.component.html',
  styleUrl: './purity-display.component.scss',
})
export class PurityDisplayComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly value = input<number>(0);
  readonly scale = input<PurityScale>('fineness');

  readonly purityClasses = computed(() => ['jip-purity-display', 'jip-purity-display--' + this.scale()]);
  readonly formatted = computed(() => {
    return this.scale() === 'karat' ? formatKarat(this.value()) : formatFineness(this.value());
  });
  readonly unitLabel = computed(() => (this.scale() === 'karat' ? 'عیار' : '/۱۰۰۰'));
}