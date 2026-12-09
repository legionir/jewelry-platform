import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

interface RadioOption {
  value: string;
  label: string;
  disabled?: boolean;
}

/**
 * jip-radio — Grouped radio buttons.
 *
 * Features: grouped, checked, disabled.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-radio',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './radio.component.html',
  styleUrl: './radio.component.scss',
})
export class RadioComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly options = input<RadioOption[]>([]);
  readonly label = input<string>('');
  readonly name = input<string>('');
  readonly value = input<string>('');
  readonly disabled = input(false);
  readonly inline = input(false);

  readonly valueChange = output<string>();

  readonly radioClasses = computed(() => {
    const parts = ['jip-radio'];
    if (this.inline()) parts.push('jip-radio--inline');
    return parts.join(' ');
  });

  readonly radioId = computed(() => 'jip-radio-' + this.name());

  onChange(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.valueChange.emit(target.value);
  }
}