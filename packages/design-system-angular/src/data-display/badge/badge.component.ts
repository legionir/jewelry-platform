import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

type BadgeVariant = 'success' | 'warning' | 'danger' | 'info';

/**
 * jip-badge — Status badge.
 *
 * Features: variant (success/warning/danger/info), pill.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-badge',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './badge.component.html',
  styleUrl: './badge.component.scss',
})
export class BadgeComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly variant = input<BadgeVariant>('info');
  readonly label = input<string>('');
  readonly pill = input(false);

  readonly badgeClasses = computed(() => {
    const parts = ['jip-badge', 'jip-badge--' + this.variant()];
    if (this.pill()) parts.push('jip-badge--pill');
    return parts.join(' ');
  });
}