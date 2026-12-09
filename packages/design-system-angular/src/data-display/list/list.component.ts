import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

interface ListItem {
  avatar?: string;
  label: string;
  subLabel?: string;
  leading?: string;
  trailing?: string;
}

/**
 * jip-list — List with items, avatar, leading/trailing actions.
 *
 * Features: list item, avatar, leading/trailing actions.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-list',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './list.component.html',
  styleUrl: './list.component.scss',
})
export class ListComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly items = input<ListItem[]>([]);
  readonly dense = input(false);

  readonly listClasses = computed(() => {
    const parts = ['jip-list'];
    if (this.dense()) parts.push('jip-list--dense');
    return parts.join(' ');
  });
}