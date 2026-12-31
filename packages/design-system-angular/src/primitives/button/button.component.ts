import { Component, input, output, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * jip-button — Primitive button.
 *
 * Variants: primary, secondary, danger, ghost
 * Sizes: sm, md, lg
 * All colors/spacing come from design tokens (CSS custom properties).
 * No raw colors.
 */
@Component({
  selector: 'jip-button',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './button.component.html',
  styleUrl: './button.component.scss',
})
export class ButtonComponent {
  readonly variant = input<'primary' | 'secondary' | 'danger' | 'ghost'>('primary');
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly disabled = input(false);
  /** نوع نوع رندر HTML دکمه؛ برای دکمه‌های ارسال فرم `submit` بدهید. */
  readonly type = input<'button' | 'submit' | 'reset'>('button');
  /** وضعیت در حال انجام (loading): با aria-busy اعلام و اسپینر کنار متن وضعیت نشان داده می‌شود (مرجع Stitch v2: animate-spin). */
  readonly busy = input(false);
  /** حالت انتخاب‌شده (toggle) برای دکمه‌های فیلتر/انتخاب؛ با aria-pressed اعلام می‌شود. */
  readonly active = input(false);
  /** برچسب دسترس‌پذیری دکمه‌های صرفاً آیکونی (مثل بندانگشتی تصویر). */
  readonly ariaLabel = input('');
  readonly clicked = output<void>();

  readonly variantClass = computed(() => `jip-button--${this.variant()}`);
  readonly sizeClass = computed(() => `jip-button--${this.size()}`);

  onClick(event: MouseEvent): void {
    if (this.disabled()) {
      event.preventDefault();
      return;
    }
    this.clicked.emit();
  }
}