import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

/**
 * jip-button — Primitive button.
 *
 * Variants: primary, secondary, danger, ghost
 * Sizes: sm, md, lg
 * All colors/spacing come from design tokens (CSS custom properties).
 * No raw colors.
 */
@Component({
  selector: 'jip-button',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './button.component.html',
  styleUrl: './button.component.scss',
})
export class ButtonComponent {
  readonly variant = input<'primary' | 'secondary' | 'danger' | 'ghost'>('primary');
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly disabled = input(false);
  readonly clicked = output<void>();

  readonly variantClass = computed(() => `jip-button--${this.variant()}`);
  readonly sizeClass = computed(() => `jip-button--${this.size()}`);

  onClick(event: MouseEvent): void {
    if (this.disabled()) {
      event.preventDefault();
      return;
    }
    this.clicked.emit();
  }
}