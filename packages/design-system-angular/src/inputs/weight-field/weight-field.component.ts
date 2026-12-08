import { Component, computed, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';

/** حداکثر ارقام اعشار مجاز برای وزن (گرم). */
const MAX_DECIMALS = 6;

/** برچسب فارسی واحد نمایش. */
const UNIT_LABELS: Record<'g' | 'qirat', string> = { g: 'گرم', qirat: 'قیر' };

/** تبدیل ارقام فارسی/عربی به ASCII؛ بدون هیچ تبدیل عددی. */
function toAsciiDigits(text: string): string {
  return text
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

/** تعداد ارقام اعشار یک رشتهٔ عددی. */
function countDecimals(text: string): number {
  const dot = text.indexOf('.');
  return dot < 0 ? 0 : text.length - dot - 1;
}

/** نرمال‌سازی: فقط ارقام ASCII و یک نقطهٔ اعشار؛ بدون محاسبهٔ float. */
function normalizeWeightText(raw: string): string {
  const ascii = toAsciiDigits(raw).replace(/[^0-9.]/g, '');
  const dot = ascii.indexOf('.');
  if (dot < 0) return ascii;
  return ascii.slice(0, dot + 1) + ascii.slice(dot + 1).replace(/\./g, '');
}

/** آیا رشته یک وزن اعشاری معتبر و غیرمنفی است؟ */
function isValidWeight(text: string): boolean {
  return /^\d+(\.\d+)?$/.test(text) && countDecimals(text) <= MAX_DECIMALS;
}

/**
 * jip-weight-field — ورودی وزن به گرم.
 *
 * قرارداد:
 * - مقدار ورودی رشتهٔ اعشاری گرم است؛ هیچ محاسبهٔ float انجام نمی‌شود.
 * - حداکثر ۶ رقم اعشار؛ وزن منفی و NaN رد می‌شود.
 * - valueChange فقط رشتهٔ اعشاری معتبر (یا رشتهٔ خالی) را emit می‌کند.
 */
@Component({
  selector: 'jip-weight-field',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './weight-field.component.html',
  styleUrl: './weight-field.component.scss',
})
export class WeightFieldComponent {
  /** وزن به گرم؛ رشتهٔ اعشاری (مثلاً «15.375»). */
  readonly value = input<string>('');
  readonly label = input<string>('');
  /** واحد نمایش؛ مقدار ذخیره‌شده همیشه گرم است. */
  readonly unit = input<'g' | 'qirat'>('g');
  /** گام ورودی؛ رشته تا هیچ تبدیل عددی لازم نباشد. */
  readonly step = input<string>('0.001');
  readonly disabled = input(false);
  readonly readonly = input(false);
  readonly name = input<string>('');

  readonly valueChange = output<string>();

  /** پیام خطای لحظه‌ای مقدار نامعتبر. */
  private readonly invalidMessage = signal('');

  readonly weightClasses = computed(() => ['jip-weight-field']);
  readonly unitLabel = computed(() => UNIT_LABELS[this.unit()]);
  readonly hasError = computed(() => this.invalidMessage().length > 0);
  readonly error = computed(() => this.invalidMessage());
  readonly fieldId = computed(() => 'jip-weight-field-' + this.name());
  readonly errorId = computed(() => 'jip-weight-field-error-' + this.name());

  /** مقدار معتبر به رشتهٔ نرمال‌شده؛ مقدار نامعتبر به رشتهٔ خالی. */
  readonly displayValue = computed(() => {
    const text = normalizeWeightText(this.value());
    return isValidWeight(text) ? text : '';
  });

  /** پردازش ورودی؛ رشتهٔ خام از قالب می‌آید تا هیچ نوع DOM لازم نباشد. */
  onInput(raw: string): void {
    if (/^\s*-/.test(raw)) {
      this.invalidMessage.set('وزن نمی‌تواند منفی باشد.');
      return;
    }

    const normalized = normalizeWeightText(raw);

    if (normalized === '') {
      this.invalidMessage.set('');
      this.valueChange.emit('');
      return;
    }

    if (countDecimals(normalized) > MAX_DECIMALS) {
      this.invalidMessage.set('وزن حداکثر شش رقم اعشار دارد.');
      return;
    }

    if (normalized.endsWith('.')) {
      this.invalidMessage.set('');
      return;
    }

    if (!isValidWeight(normalized)) {
      this.invalidMessage.set('وزن نامعتبر است.');
      return;
    }

    this.invalidMessage.set('');
    this.valueChange.emit(normalized);
  }
}
