import { Component, computed, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ToastComponent } from '../toast/toast.component';
import type { ToastPosition } from '../toast/toast.component';
import { ToastService } from '../toast/toast.service';

/**
 * jip-toast-container — fixed stacked host for ToastService toasts.
 *
 * Place once per app (app shell). Position mirrors jip-toast positions.
 * Enter motion follows the motion tokens; pointer-events stay on toasts.
 */
@Component({
  selector: 'jip-toast-container',
  standalone: true,
  imports: [CommonModule, ToastComponent],
  templateUrl: './toast-container.component.html',
  styleUrl: './toast-container.component.scss',
})
export class ToastContainerComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly position = input<ToastPosition>('bottom-center');
  readonly maxVisible = input(4);

  readonly toastService = inject(ToastService);

  readonly visibleToasts = computed(() => {
    const all = this.toastService.toasts();
    const max = this.maxVisible();
    return max > 0 ? all.slice(-max) : all;
  });
}
