import { Component, input, output, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

export type InputType = 'text' | 'email' | 'number' | 'password' | 'tel' | 'date';

/** Inputmode hints for mobile keyboards (decimal/numeric/tel/email/search/url/none). */
export type InputMode = 'text' | 'decimal' | 'numeric' | 'tel' | 'email' | 'search' | 'url' | 'none';

/**
 * jip-input — Form input.
 *
 * Features: text/email/number/password, label, helper-text, error-state, disabled, RTL-aware.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-input',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './input.component.html',
  styleUrl: './input.component.scss',
})
export class InputComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly type = input<InputType>('text');
  readonly label = input<string>('');
  readonly helperText = input<string>('');
  readonly errorText = input<string>('');
  readonly disabled = input(false);
  readonly readonly = input(false);
  readonly placeholder = input<string>('');
  readonly inputmode = input<InputMode | ''>('');
  readonly maxlength = input<number | null>(null);
  readonly name = input<string>('');
  readonly value = input<string>('');

  readonly valueChange = output<string>();

  readonly inputClasses = computed(() => ['jip-input']);
  readonly hasError = computed(() => this.errorText().length > 0);
  readonly revealed = signal(false);
  readonly showPassword = computed(() => this.type() === 'password' && this.revealed());

  readonly inputId = computed(() => 'jip-input-' + this.name());
  readonly helperId = computed(() => 'jip-input-helper-' + this.name());
  readonly errorId = computed(() => 'jip-input-error-' + this.name());

  onInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.valueChange.emit(target.value);
  }

  togglePasswordVisibility(): void {
    this.revealed.update((v) => !v);
  }
}