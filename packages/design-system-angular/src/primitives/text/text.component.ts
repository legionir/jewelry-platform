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
  styleUrl: './text.component.scss',
})
export class TextComponent {
  readonly size = input<'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl'>('md');
  readonly weight = input<'regular' | 'medium' | 'semibold' | 'bold'>('regular');
  readonly lineHeight = input<'none' | 'tight' | 'heading' | 'body' | 'relaxed'>('body');
  readonly muted = input(false);
  readonly variant = input<'' | 'heading' | 'body' | 'caption' | 'display'>('');

  readonly sizeClass = computed(() => {
    switch (this.variant()) {
      case 'heading': return 'jip-text--xl';
      case 'display': return 'jip-text--3xl';
      case 'caption': return 'jip-text--sm';
      default: return `jip-text--${this.size()}`;
    }
  });
  readonly weightClass = computed(() => {
    if (this.variant() === 'heading' || this.variant() === 'display') return 'jip-text--w-bold';
    return `jip-text--w-${this.weight()}`;
  });
  readonly lineHeightClass = computed(() => {
    if (this.variant() === 'heading') return 'jip-text--lh-heading';
    if (this.variant() === 'display') return 'jip-text--lh-tight';
    return `jip-text--lh-${this.lineHeight()}`;
  });
  readonly mutedClass = computed(() => (this.muted() || this.variant() === 'caption' ? 'jip-text--muted' : ''));
}