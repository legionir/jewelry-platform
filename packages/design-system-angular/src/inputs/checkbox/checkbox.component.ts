import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

/**
 * jip-checkbox — Checkbox with indeterminate support.
 *
 * Features: indeterminate, checked, disabled.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-checkbox',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './checkbox.component.html',
  styleUrl: './checkbox.component.scss',
})
export class CheckboxComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly label = input<string>('');
  readonly checked = input(false);
  readonly indeterminate = input(false);
  readonly disabled = input(false);
  readonly name = input<string>('');
  readonly value = input<string>('');

  readonly checkedChange = output<boolean>();

  readonly checkboxId = computed(() => 'jip-checkbox-' + this.name() + '-' + this.value());

  onChange(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.checkedChange.emit(target.checked);
  }
}