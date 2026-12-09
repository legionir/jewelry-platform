import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

type SkeletonShape = 'circle' | 'rect' | 'line';

/**
 * jip-skeleton — Loading placeholder.
 *
 * Features: pulse animation, RTL-aware.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-skeleton',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './skeleton.component.html',
  styleUrl: './skeleton.component.scss',
})
export class SkeletonComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly shape = input<SkeletonShape>('rect');
  readonly width = input<string>('100%');
  readonly height = input<string>('16px');

  readonly skeletonClasses = computed(() => ['jip-skeleton', 'jip-skeleton--' + this.shape()]);
}