import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { formatWeight } from '@jip/formatting';
import { tokens } from '../../foundations/tokens';

/**
 * jip-weight-display — Display-only weight.
 *
 * Features: grams + display precision, from @jip/formatting.
 * No domain calculation — display only.
 */
@Component({
  selector: 'jip-weight-display',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './weight-display.component.html',
  styleUrl: './weight-display.component.scss',
})
export class WeightDisplayComponent {
  readonly grams = input<number>(0);
  readonly decimals = input<number>(3);

  readonly weightClasses = computed(() => ['jip-weight-display']);
  readonly formatted = computed(() => formatWeight(this.grams(), this.decimals()));
}