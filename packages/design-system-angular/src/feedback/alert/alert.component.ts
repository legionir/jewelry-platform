import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

type AlertVariant = 'success' | 'warning' | 'danger' | 'info';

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
  readonly variant = input<AlertVariant>('info');
  readonly message = input<string>('');
  readonly dismissible = input(false);

  readonly dismiss = output<void>();

  readonly alertClasses = computed(() => ['jip-alert', 'jip-alert--' + this.variant()]);
  readonly visible = computed(() => true);

  onDismiss(): void {
    this.dismiss.emit();
  }
}