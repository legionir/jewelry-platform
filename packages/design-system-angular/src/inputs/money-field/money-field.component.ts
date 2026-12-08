import { Component, computed, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { toEnglishDigits, toPersianDigits, toRialInt } from '@jip/formatting';

/** جداکنندهٔ هزارگان در ماسک نمایشی. */
const GROUP_SEPARATOR = '٬';

/** حداقل شکل ورودی متنی لازم؛ tsconfig.lib.json کتابخانهٔ DOM را بار نمی‌کند. */
interface MoneyInputTarget {
  value: string;
  selectionStart: number | null;
  setSelectionRange(start: number, end: number): void;
}

/** آیا کاراکتر یک رقم (ASCII یا فارسی) است؟ */
function isDigit(ch: string): boolean {
  return /[0-9۰-۹]/.test(ch);
}

/** تعداد ارقام یک رشته؛ برای بازگرداندن مکان نشانگر پس از ماسک. */
function countDigits(text: string): number {
  let count = 0;
  for (const ch of text) {
    if (isDigit(ch)) count += 1;
  }
  return count;
}

/** گروه‌بندی ارقام برای خوانایی؛ فقط نمایشی، مقدار منطقی تغییر نمی‌کند. */
function maskDigits(digits: string): string {
  return toPersianDigits(digits.replace(/\B(?=(\d{3})+(?!\d))/g, GROUP_SEPARATOR));
}

/**
 * jip-money-field — ورودی مبلغ ریالی.
 *
 * - مقدار همیشه integer ریال است؛ اعشار ریال پذیرفته نمی‌شود.
 * - ماسک فقط برای خوانایی است (گروه‌بندی هزارگان و ارقام فارسی)؛
 *   parse با toRialInt از @jip/formatting انجام می‌شود و هیچ محاسبهٔ float رخ نمی‌دهد.
 * - valueChange فقط برای رشتهٔ integer-rial معتبر (یا رشتهٔ خالی برای پاک کردن) emit می‌شود.
 * - مقدار نامعتبر (RangeError از toRialInt) رد می‌شود و به خروجی نمی‌رسد.
 */
@Component({
  selector: 'jip-money-field',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './money-field.component.html',
  styleUrl: './money-field.component.scss',
})
export class MoneyFieldComponent {
  /** مقدار پایه به ریال؛ رشتهٔ integer-rial یا number. */
  readonly value = input<string | number>('');
  readonly label = input<string>('');
  readonly placeholder = input<string>('');
  readonly disabled = input(false);
  readonly readonly = input(false);
  readonly name = input<string>('');
  readonly dir = input<'ltr' | 'rtl'>('ltr');

  readonly valueChange = output<string>();

  /** خطای لحظه‌ای برای مقداری که در حال تایپ معتبر نیست. */
  private readonly invalidMessage = signal('');

  readonly moneyClasses = computed(() => ['jip-money-field']);
  readonly hasError = computed(() => this.invalidMessage().length > 0);
  readonly error = computed(() => this.invalidMessage());
  readonly fieldId = computed(() => 'jip-money-field-' + this.name());
  readonly errorId = computed(() => 'jip-money-field-error-' + this.name());

  /** مقدار معتبر به رشتهٔ integer-rial؛ مقدار نامعتبر به رشتهٔ خالی. */
  readonly normalizedValue = computed(() => {
    const raw = this.value();
    if (String(raw).trim() === '') return '';
    try {
      return toRialInt(raw).toString();
    } catch {
      return '';
    }
  });

  /** نمایش ماسک‌شدهٔ فقط برای خوانایی؛ مقدار منطقی دست‌نخورده می‌ماند. */
  readonly displayValue = computed(() => {
    const normalized = this.normalizedValue();
    return normalized === '' ? '' : maskDigits(normalized);
  });

  onInput(event: Event): void {
    const target = (event as unknown as { target: MoneyInputTarget }).target;
    const raw = target.value;
    const caret = target.selectionStart ?? raw.length;
    const digitsBeforeCaret = countDigits(raw.slice(0, caret));
    const digits = toEnglishDigits(raw.replace(/[^0-9۰-۹]/g, ''));

    if (digits === '') {
      this.invalidMessage.set('');
      target.value = '';
      this.valueChange.emit('');
      return;
    }

    try {
      const parsed = toRialInt(digits);
      this.invalidMessage.set('');
      this.valueChange.emit(parsed.toString());
      const masked = maskDigits(digits);
      target.value = masked;
      let index = 0;
      let seen = 0;
      while (index < masked.length && seen < digitsBeforeCaret) {
        if (isDigit(masked[index])) seen += 1;
        index += 1;
      }
      target.setSelectionRange(index, index);
    } catch {
      this.invalidMessage.set('مبلغ باید یک عدد صحیح ریالی باشد؛ اعشار مجاز نیست.');
    }
  }
}
