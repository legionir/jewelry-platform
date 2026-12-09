import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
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
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss',
})
export class SidebarComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly items = input<SidebarItem[]>([]);
  readonly collapsed = input(false);
  readonly drawer = input(false);
  readonly open = input(true);

  readonly openChange = output<boolean>();

  readonly collapsedChange = output<boolean>();

  readonly sidebarClasses = computed(() => {
    const parts = ['jip-sidebar'];
    if (this.collapsed()) parts.push('jip-sidebar--collapsed');
    if (this.drawer()) parts.push('jip-sidebar--drawer');
    if (this.drawer() && this.open()) parts.push('jip-sidebar--drawer-open');
    return parts.join(' ');
  });

  readonly isExpanded = computed(() => !this.collapsed() && !this.drawer());

  toggleCollapse(): void {
    if (this.drawer()) {
      this.openChange.emit(!this.open());
      return;
    }
    this.collapsedChange.emit(!this.collapsed());
  }
}