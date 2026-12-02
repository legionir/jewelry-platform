import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * jip-grid — 12-column responsive grid primitive.
 *
 * columns: number of columns (default 12)
 * gap: spacing token step
 * All spacing comes from design tokens (CSS custom properties).
 * No raw colors.
 */
@Component({
  selector: 'jip-grid',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './grid.component.html',
  styleUrl: './grid.component.scss',
})
export class GridComponent {
  readonly columns = input(12);
  readonly gap = input<'0' | '0-5' | '1' | '2' | '3' | '4' | '5' | '6' | '8'>('4');

  readonly gapClass = computed(() => `jip-grid--gap-${this.gap()}`);
}