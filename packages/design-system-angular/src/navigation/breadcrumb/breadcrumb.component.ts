import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { tokens } from '../../foundations/tokens';

interface BreadcrumbItem {
  label: string;
  link?: string;
}

/**
 * jip-breadcrumb — Breadcrumb path.
 *
 * Features: path with separator, aria-label, RTL-aware.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-breadcrumb',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './breadcrumb.component.html',
  styleUrl: './breadcrumb.component.scss',
})
export class BreadcrumbComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly items = input<BreadcrumbItem[]>([]);
  readonly separator = input<string>('/');
  readonly ariaLabel = input<string>('مسیر ناوبری');

  readonly breadcrumbClasses = computed(() => ['jip-breadcrumb']);
  readonly lastItem = computed(() => this.items().at(-1));
}