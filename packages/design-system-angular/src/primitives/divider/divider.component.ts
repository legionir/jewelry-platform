import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * jip-divider — Primitive divider.
 *
 * orientation: horizontal, vertical
 * All colors/spacing come from design tokens (CSS custom properties).
 * No raw colors.
 */
@Component({
  selector: 'jip-divider',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './divider.component.html',
  styleUrl: './divider.component.scss',
})
export class DividerComponent {
  readonly orientation = input<'horizontal' | 'vertical'>('horizontal');

  readonly orientationClass = computed(() => `jip-divider--${this.orientation()}`);
}