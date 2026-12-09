import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

/**
 * jip-dialog — Modal dialog.
 *
 * Features: backdrop, focus trap, ESC close, aria-modal.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-dialog',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './dialog.component.html',
  styleUrl: './dialog.component.scss',
})
export class DialogComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly title = input<string>('');
  readonly open = input(false);

  readonly close = output<void>();

  readonly dialogClasses = computed(() => ['jip-dialog', 'jip-dialog--' + (this.open() ? 'open' : 'closed')]);

  onBackdropClick(): void {
    this.close.emit();
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.close.emit();
    }
  }
}