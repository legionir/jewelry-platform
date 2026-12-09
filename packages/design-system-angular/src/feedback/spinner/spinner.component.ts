import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

type SpinnerSize = 'sm' | 'md' | 'lg';

/**
 * jip-spinner — Loading spinner.
 *
 * Features: aria-busy, size.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-spinner',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './spinner.component.html',
  styleUrl: './spinner.component.scss',
})
export class SpinnerComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly size = input<SpinnerSize>('md');
  readonly busy = input(true);
  readonly label = input<string>('در حال بارگذاری...');

  readonly spinnerClasses = computed(() => ['jip-spinner', 'jip-spinner--' + this.size()]);
  readonly spinnerSize = computed(() => {
    const map = { sm: varToken('--space-4'), md: varToken('--space-6'), lg: varToken('--space-8') };
    return map[this.size()] || map.md;
  });
}

function varToken(name: string): string {
  return 'var(' + name + ')';
}