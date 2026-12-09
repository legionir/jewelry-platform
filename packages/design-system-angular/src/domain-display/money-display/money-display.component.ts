import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { formatMoneyPair, formatRial, formatToman } from '@jip/formatting';

type MoneyUnit = 'rial' | 'toman';

/**
 * jip-money-display — نمایش پول با برچسب واحد.
 *
 * قرارداد نمایش:
 * - مقدار ورودی همیشه ریال (integer) است؛ هیچ تبدیلی در داده اعمال نمی‌شود.
 * - تبدیل ۱۰ ریال = ۱ تومان فقط وقتی است که showTomanEquivalent فعال باشد
 *   و صرفاً برای خوانایی کاربر است (نه برای ذخیره‌سازی یا محاسبه).
 */
@Component({
  selector: 'jip-money-display',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './money-display.component.html',
})
export class MoneyDisplayComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  /** مبلغ پایه، همیشه به ریال (string برای BIGINT یا number). */
  readonly amount = input.required<string | number>();
  readonly unit = input<MoneyUnit>('rial');
  readonly showUnit = input<boolean>(true);
  /** نمایش معادل تومانی (۱۰:۱) کنار ریال؛ فقط نمایش، بدون تغییر مقدار اصلی. */
  readonly showTomanEquivalent = input<boolean>(false);

  readonly formatted = computed(() =>
    this.unit() === 'toman' ? formatToman(this.amount()) : formatRial(this.amount()),
  );
  /** جفت نمایشی ریال/تومان؛ تبدیل ۱۰:۱ فقط در این محاسبه انجام می‌شود. */
  readonly pair = computed(() => formatMoneyPair(this.amount()));
  readonly unitLabel = computed(() => (this.unit() === 'toman' ? 'تومان' : 'ریال'));
  readonly moneyClasses = computed(() => ['jip-money-display', 'jip-money-display--' + this.unit()]);
  readonly ariaLabel = computed(() => {
    const base = `${this.formatted()} ${this.unitLabel()}`;
    return this.showTomanEquivalent() ? `${base}؛ معادل ${this.pair().toman} تومان` : base;
  });
}
