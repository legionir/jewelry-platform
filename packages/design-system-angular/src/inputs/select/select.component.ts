import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/**
 * jip-select — Dropdown select.
 *
 * Features: dropdown with aria-expanded, selection, placeholder.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-select',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './select.component.html',
  styleUrl: './select.component.scss',
})
export class SelectComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly options = input<SelectOption[]>([]);
  readonly label = input<string>('');
  readonly placeholder = input<string>('انتخاب کنید');
  readonly disabled = input(false);
  readonly readonly = input(false);
  readonly name = input<string>('');
  readonly value = input<string>('');

  readonly valueChange = output<string>();

  readonly selectClasses = computed(() => ['jip-select']);
  readonly isOpen = computed(() => false);

  readonly selectId = computed(() => 'jip-select-' + this.name());

  onChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.valueChange.emit(target.value);
  }
}