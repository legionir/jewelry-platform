import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * jip-text — Typography primitive.
 *
 * size: xs, sm, md, lg, xl, 2xl, 3xl, 4xl
 * weight: regular, medium, semibold, bold
 * lineHeight: none, tight, heading, body, relaxed
 * All values come from design tokens (CSS custom properties).
 * No raw colors.
 */
@Component({
  selector: 'jip-text',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './text.component.html',
})
export class TextComponent {
  readonly size = input<'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl'>('md');
  readonly weight = input<'regular' | 'medium' | 'semibold' | 'bold'>('regular');
  readonly lineHeight = input<'none' | 'tight' | 'heading' | 'body' | 'relaxed'>('body');
  readonly muted = input(false);

  readonly sizeClass = computed(() => `jip-text--${this.size()}`);
  readonly weightClass = computed(() => `jip-text--w-${this.weight()}`);
  readonly lineHeightClass = computed(() => `jip-text--lh-${this.lineHeight()}`);
  readonly mutedClass = computed(() => (this.muted() ? 'jip-text--muted' : ''));
}