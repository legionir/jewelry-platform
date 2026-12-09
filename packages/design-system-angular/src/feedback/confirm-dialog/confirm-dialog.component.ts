import { Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DialogComponent } from '../dialog/dialog.component';
import { ButtonComponent } from '../../primitives/button/button.component';

/**
 * jip-confirm-dialog — confirm pattern over jip-dialog.
 *
 * Persian defaults; danger styles the confirm action. Emits confirm/cancel;
 * loading locks both actions. All colors/spacing from design tokens.
 */
@Component({
  selector: 'jip-confirm-dialog',
  standalone: true,
  imports: [CommonModule, DialogComponent, ButtonComponent],
  templateUrl: './confirm-dialog.component.html',
  styleUrl: './confirm-dialog.component.scss',
})
export class ConfirmDialogComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly open = input(false);
  readonly title = input<string>('تأیید عملیات');
  readonly message = input<string>('');
  readonly confirmText = input<string>('تأیید');
  readonly cancelText = input<string>('انصراف');
  readonly danger = input(true);
  readonly loading = input(false);

  readonly confirm = output<void>();
  readonly cancel = output<void>();

  onConfirm(): void {
    if (!this.loading()) {
      this.confirm.emit();
    }
  }

  onCancel(): void {
    this.cancel.emit();
  }
}
