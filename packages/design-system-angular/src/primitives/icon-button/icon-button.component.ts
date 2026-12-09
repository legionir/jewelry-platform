import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * jip-icon-button — Primitive icon button.
 *
 * Variants: primary, secondary, danger, ghost
 * Sizes: sm, md, lg
 * All colors/spacing come from design tokens (CSS custom properties).
 * No raw colors.
 */
@Component({
  selector: 'jip-icon-button',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './icon-button.component.html',
  styleUrl: './icon-button.component.scss',
})
export class IconButtonComponent {
  readonly variant = input<'primary' | 'secondary' | 'danger' | 'ghost'>('ghost');
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly disabled = input(false);
  readonly ariaLabel = input('');
  readonly clicked = output<void>();

  readonly variantClass = computed(() => `jip-icon-button--${this.variant()}`);
  readonly sizeClass = computed(() => `jip-icon-button--${this.size()}`);

  onClick(event: MouseEvent): void {
    if (this.disabled()) {
      event.preventDefault();
      return;
    }
    this.clicked.emit();
  }
}