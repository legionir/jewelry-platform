import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { tokens } from '../../foundations/tokens';

/**
 * jip-textarea — Multi-line text input.
 *
 * Features: rows, resize, disabled.
 * All colors/spacing from design tokens. No raw colors.
 */
@Component({
  selector: 'jip-textarea',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './textarea.component.html',
  styleUrl: './textarea.component.scss',
})
export class TextareaComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly label = input<string>('');
  readonly helperText = input<string>('');
  readonly errorText = input<string>('');
  readonly disabled = input(false);
  readonly readonly = input(false);
  readonly placeholder = input<string>('');
  readonly name = input<string>('');
  readonly value = input<string>('');
  readonly rows = input<number>(4);
  readonly resize = input<'none' | 'both' | 'vertical' | 'horizontal'>('vertical');

  readonly valueChange = output<string>();

  readonly textareaClasses = computed(() => ['jip-textarea']);
  readonly hasError = computed(() => this.errorText().length > 0);

  readonly textareaId = computed(() => 'jip-textarea-' + this.name());
  readonly helperId = computed(() => 'jip-textarea-helper-' + this.name());
  readonly errorId = computed(() => 'jip-textarea-error-' + this.name());

  onInput(event: Event): void {
    const target = event.target as HTMLTextAreaElement;
    this.valueChange.emit(target.value);
  }
}