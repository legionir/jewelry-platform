import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

interface Tab {
  id: string;
  label: string;
  disabled?: boolean;
}

/**
 * jip-tabs — Tab list with panels.
 *
 * Features: tab list, tab panels, keyboard navigation.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-tabs',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './tabs.component.html',
  styleUrl: './tabs.component.scss',
})
export class TabsComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly tabs = input<Tab[]>([]);
  readonly value = input<string>('');

  readonly valueChange = output<string>();

  readonly tabsClasses = computed(() => ['jip-tabs']);
  readonly activeId = computed(() => this.value() || (this.tabs()[0]?.id || ''));

  selectTab(id: string): void {
    const tab = this.tabs().find((t) => t.id === id);
    if (!tab?.disabled) {
      this.valueChange.emit(id);
    }
  }

  onKeydown(event: KeyboardEvent, id: string): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.selectTab(id);
    }
  }
}