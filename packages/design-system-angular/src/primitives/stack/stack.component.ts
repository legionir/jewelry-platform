import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * jip-stack — Flex stack primitive.
 *
 * direction: column, row
 * spacing: spacing token step
 * All spacing comes from design tokens (CSS custom properties).
 * No raw colors.
 */
@Component({
  selector: 'jip-stack',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './stack.component.html',
  styleUrl: './stack.component.scss',
})
export class StackComponent {
  readonly direction = input<'column' | 'row'>('column');
  readonly spacing = input<'0' | '0-5' | '1' | '2' | '3' | '4' | '5' | '6' | '8'>('2');

  readonly directionClass = computed(() => `jip-stack--${this.direction()}`);
  readonly spacingClass = computed(() => `jip-stack--sp-${this.spacing()}`);
}