import { Component, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { formatWeight } from '@jip/formatting';

/** حداکثر تعداد رقم اعشار معنادار در نمایش. */
const MAX_DECIMALS = 6;
/** صفر فارسی و جداکنندهٔ اعشاری که Intl با locale فارسی تولید می‌کند. */
const PERSIAN_ZERO = '۰';
const PERSIAN_DECIMAL_SEPARATOR = '٫';

/**
 * حذف صفرهای پایانی اعشاری؛ «۱۵٫۳۷۵۰۰۰» به «۱۵٫۳۷۵» و «۱۵٫۰۰۰۰۰»
 * به «۱۵» تبدیل می‌شود تا حداکثر ۶ رقم اعشار معنادار باقی بماند.
 */
function trimTrailingZeros(value: string): string {
  const separatorIndex = value.indexOf(PERSIAN_DECIMAL_SEPARATOR);
  if (separatorIndex < 0) return value;
  let end = value.length;
  while (end > separatorIndex + 1 && value[end - 1] === PERSIAN_ZERO) end -= 1;
  return end === separatorIndex + 1 ? value.slice(0, separatorIndex) : value.slice(0, end);
}

/**
 * jip-weight-display — نمایش وزن گرم با دقت مشخص.
 *
 * قرارداد:
 * - وزن canonical گرم است و با «number» یا «string» عددی می‌آید.
 * - عدد ورودی ابتدا به رشتهٔ اعشاری تبدیل می‌شود؛ هیچ محاسبهٔ float روی آن انجام نمی‌شود.
 * - وزن منفی یا غیرقابل‌اعتبار (NaN/Infinity) رد می‌شود و به‌صورت ۰ نمایش داده می‌شود
 *   (fallback عددی؛ نمایش خطای جداگانه در این کامپوننت انجام نمی‌شود).
 * - تبدیل به قیر (carat) در این کامپوننت انجام نمی‌شود؛ فقط گرم نمایش داده می‌شود.
 */
@Component({
  selector: 'jip-weight-display',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './weight-display.component.html',
})
export class WeightDisplayComponent {
  readonly dir = input<'ltr' | 'rtl'>('rtl');
  /** وزن به گرم؛ عدد صحیح یا عدد اعشاری. */
  readonly grams = input.required<number | string>();
  /** تعداد رقم اعشار نمایش؛ پیش‌فرض ۶ و حداکثر ۶ (صفرهای پایانی trim می‌شوند). */
  readonly decimals = input<number>(6);

  /** وزن معتبر و غیرمنفی؛ در غیر این صورت ۰. */
  readonly safeGrams = computed<number>(() => {
    const raw = this.grams();
    // عدد را ابتدا به رشتهٔ اعشاری تبدیل می‌کنیم تا هیچ محاسبهٔ float
    // (تقسیم، ضرب یا گردکردن) روی مقدار انجام نشود؛ سپس فقط برای formatWeight
    // به عدد برمی‌گردیم.
    const text = typeof raw === 'string' ? raw.trim() : String(raw);
    const value = Number(text);
    if (!Number.isFinite(value) || value < 0) return 0;
    return value;
  });

  /** وزن قالب‌بندی‌شده با دقت محدود و بدون صفرهای پایانی. */
  readonly formatted = computed(() => {
    const decimals = Math.min(Math.max(Math.trunc(this.decimals()), 0), MAX_DECIMALS);
    return trimTrailingZeros(formatWeight(this.safeGrams(), decimals));
  });

  readonly weightClasses = computed(() => ['jip-weight-display']);
  readonly ariaLabel = computed(() => `${this.formatted()} گرم`);
}
