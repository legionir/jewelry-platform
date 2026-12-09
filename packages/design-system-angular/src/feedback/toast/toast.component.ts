import { Component, computed, input, output } from '@angular/core';
import type { OnChanges, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';

export type ToastPosition =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'top-center'
  | 'bottom-center';

export type ToastVariant = 'success' | 'warning' | 'danger' | 'info';

const VARIANT_ICONS: Record<ToastVariant, string> = {
  success: '\u2713',
  warning: '\u26A0',
  danger: '\u2715',
  info: '\u2139',
};

/**
 * jip-toast — Toast notification.
 *
 * Features: variant, position (when standalone/fixed), optional title,
 * auto-dismiss timer with progress bar, aria-live. When rendered inside
 * jip-toast-container pass [fixed]="false" so the container owns placement.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-toast',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './toast.component.html',
  styleUrl: './toast.component.scss',
})
export class ToastComponent implements OnInit, OnChanges, OnDestroy {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly variant = input<ToastVariant>('info');
  readonly title = input<string>('');
  readonly message = input<string>('');
  readonly position = input<ToastPosition>('top-right');
  readonly fixed = input(true);
  readonly showIcon = input(true);
  readonly autoDismiss = input(true);
  readonly duration = input<number>(5000);

  readonly dismiss = output<void>();

  readonly toastClasses = computed(() => {
    const parts = ['jip-toast', 'jip-toast--' + this.variant()];
    if (this.fixed()) {
      parts.push('jip-toast--' + this.position());
    } else {
      parts.push('jip-toast--static');
    }
    return parts.join(' ');
  });

  readonly icon = computed(() => VARIANT_ICONS[this.variant()]);

  private timer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.armTimer();
  }

  ngOnChanges(): void {
    this.armTimer();
  }

  ngOnDestroy(): void {
    this.clearTimer();
  }

  onDismiss(): void {
    this.dismiss.emit();
  }

  private armTimer(): void {
    this.clearTimer();
    if (!this.autoDismiss() || this.duration() <= 0 || typeof setTimeout === 'undefined') {
      return;
    }
    this.timer = setTimeout(() => this.dismiss.emit(), this.duration());
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
