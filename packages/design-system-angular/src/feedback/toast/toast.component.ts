import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

type ToastPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'top-center' | 'bottom-center';

type ToastVariant = 'success' | 'warning' | 'danger' | 'info';

/**
 * jip-toast — Toast notification.
 *
 * Features: position, auto-dismiss, aria-live.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-toast',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './toast.component.html',
  styleUrl: './toast.component.scss',
})
export class ToastComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly variant = input<ToastVariant>('info');
  readonly message = input<string>('');
  readonly position = input<ToastPosition>('top-right');
  readonly autoDismiss = input(true);
  readonly duration = input<number>(5000);

  readonly dismiss = output<void>();

  readonly toastClasses = computed(() => {
    const parts = ['jip-toast', 'jip-toast--' + this.variant(), 'jip-toast--' + this.position()];
    return parts.join(' ');
  });

  readonly visible = computed(() => true);

  onDismiss(): void {
    this.dismiss.emit();
  }
}