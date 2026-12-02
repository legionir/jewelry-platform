import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

interface SidebarItem {
  label: string;
  icon?: string;
  link?: string;
  children?: SidebarItem[];
}

/**
 * jip-sidebar — Collapsible side navigation.
 *
 * Features: collapsible, drawer for mobile, aria-expanded.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-sidebar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
})
export class SidebarComponent {
  readonly items = input<SidebarItem[]>([]);
  readonly collapsed = input(false);
  readonly drawer = input(false);

  readonly collapsedChange = output<boolean>();

  readonly sidebarClasses = computed(() => {
    const parts = ['jip-sidebar'];
    if (this.collapsed()) parts.push('jip-sidebar--collapsed');
    if (this.drawer()) parts.push('jip-sidebar--drawer');
    return parts.join(' ');
  });

  readonly isExpanded = computed(() => !this.collapsed() && !this.drawer());

  toggleCollapse(): void {
    this.collapsedChange.emit(!this.collapsed());
  }
}