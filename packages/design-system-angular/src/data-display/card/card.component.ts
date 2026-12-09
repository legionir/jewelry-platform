import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

/**
 * jip-card — Surface container.
 *
 * Features: surface, padding, border-radius from tokens.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-card',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './card.component.html',
  styleUrl: './card.component.scss',
})
export class CardComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly padding = input<'none' | 'sm' | 'md' | 'lg'>('md');
  readonly radius = input<'none' | 'sm' | 'md' | 'lg'>('md');
  readonly bordered = input(true);

  readonly cardClasses = computed(() => {
    const parts = ['jip-card', 'jip-card--pad-' + this.padding(), 'jip-card--radius-' + this.radius()];
    if (!this.bordered()) parts.push('jip-card--borderless');
    return parts.join(' ');
  });
}