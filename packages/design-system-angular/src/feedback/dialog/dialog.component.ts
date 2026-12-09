import { Component, ElementRef, computed, effect, input, output, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';

export type DialogSize = 'sm' | 'md' | 'lg';

/**
 * jip-dialog — Modal dialog.
 *
 * Features: backdrop, ESC close, focus trap, body scroll-lock, aria-modal.
 * Enter motion (backdrop fade + panel pop) lives in dialog.component.scss
 * and follows the motion tokens. All colors/spacing from design tokens.
 */
@Component({
  selector: 'jip-dialog',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './dialog.component.html',
  styleUrl: './dialog.component.scss',
})
export class DialogComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  readonly title = input<string>('');
  readonly open = input(false);
  readonly size = input<DialogSize>('md');
  readonly dismissible = input(true);
  readonly showClose = input(true);

  readonly close = output<void>();

  readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  readonly dialogClasses = computed(() => ['jip-dialog', 'jip-dialog--' + this.size()]);

  constructor() {
    effect((onCleanup) => {
      if (!this.open() || typeof document === 'undefined') {
        return;
      }
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      const timer = setTimeout(() => this.panel()?.nativeElement.focus(), 0);
      onCleanup(() => {
        document.body.style.overflow = prev;
        clearTimeout(timer);
      });
    });
  }

  onBackdropClick(): void {
    if (this.dismissible()) {
      this.close.emit();
    }
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      if (this.dismissible()) {
        this.close.emit();
      }
      return;
    }
    if (event.key === 'Tab') {
      this.trapTab(event);
    }
  }

  private trapTab(event: KeyboardEvent): void {
    const root = this.panel()?.nativeElement;
    if (!root || typeof document === 'undefined') {
      return;
    }
    const nodes = root.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    const items = Array.from(nodes).filter((el) => !el.hasAttribute('disabled') && el.tabIndex >= 0);
    if (items.length === 0) {
      event.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (event.shiftKey && (active === first || !root.contains(active))) {
      last.focus();
      event.preventDefault();
    } else if (!event.shiftKey && active === last) {
      first.focus();
      event.preventDefault();
    }
  }
}
