import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

type AlertVariant = 'success' | 'warning' | 'danger' | 'info' | 'error';

/**
 * jip-alert — Inline alert.
 *
 * Features: variant (success/warning/danger/info), dismissible, role="alert".
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-alert',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './alert.component.html',
  styleUrl: './alert.component.scss',
})
export class AlertComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly variant = input<AlertVariant>('info');
  readonly message = input<string>('');
  readonly dismissible = input(false);
  /** برچسب دکمه‌ی اقدام (مثلاً «تمدید اشتراک»)؛ خالی یعنی بدون دکمه. */
  readonly actionLabel = input<string>('');
  /** آیکون اختیاری کنار برچسب اقدام (اختیاری؛ بدون آیکون هم کار می‌کند). */
  readonly actionVariant = input<'solid' | 'ghost'>('solid');

  readonly dismiss = output<void>();
  readonly action = output<void>();

  readonly resolvedVariant = computed(() => (this.variant() === 'error' ? 'danger' : this.variant()));

  readonly alertClasses = computed(() => ['jip-alert', 'jip-alert--' + this.resolvedVariant()]);
  readonly visible = computed(() => true);

  onDismiss(): void {
    this.dismiss.emit();
  }

  onAction(): void {
    this.action.emit();
  }
}