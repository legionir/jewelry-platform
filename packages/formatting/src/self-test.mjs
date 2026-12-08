import {
  formatDate,
  formatDateTime,
  formatDateJalali,
  formatRelative,
  formatNumber,
  formatPercent,
  toEnglishDigits,
  toPersianDigits,
  formatRial,
  formatToman,
  formatMoney,
  formatMoneyWithUnit,
  formatWeight,
  formatCarat,
  formatFineness,
  formatKarat,
} from './index.ts';

const now = new Date('2026-01-15T14:30:45+03:30');

console.log('=== تاریخ ===');
console.log('formatDate:', formatDate(now));
console.log('formatDateTime:', formatDateTime(now));
console.log('formatDateJalali:', formatDateJalali(now));
console.log('formatRelative (3 روز قبل):', formatRelative(new Date('2026-01-12T14:30:45+03:30'), now));
console.log('formatRelative (ISO string):', formatRelative('2026-01-12T14:30:45+03:30', now));

console.log('\n=== عدد ===');
console.log('formatNumber(1234567.89):', formatNumber(1234567.89));
console.log('formatPercent(0.125):', formatPercent(0.125));
console.log('toEnglishDigits("۱۲۳۴۵"):', toEnglishDigits('۱۲۳۴۵'));
console.log('toPersianDigits("12345"):', toPersianDigits('12345'));

console.log('\n=== پول ===');
console.log('formatRial("1234567890"):', formatRial('1234567890'));
console.log('formatRial(1234567890):', formatRial(1234567890));
console.log('formatToman("1234567890"):', formatToman('1234567890'));
console.log('formatMoney("1234567890", "toman"):', formatMoney('1234567890', 'toman'));
console.log('formatMoney("1234567890", "rial"):', formatMoney('1234567890', 'rial'));
console.log('formatMoneyWithUnit("1234567890"):', formatMoneyWithUnit('1234567890'));
console.log('formatMoneyWithUnit("1234567890", { unit: "toman" }):', formatMoneyWithUnit('1234567890', { unit: 'toman' }));
console.log('formatMoneyWithUnit("1234567890", { unit: "toman", decimals: 0 }):', formatMoneyWithUnit('1234567890', { unit: 'toman', decimals: 0 }));
console.log('formatMoneyWithUnit("1234567890", { unit: "toman", decimals: 3 }):', formatMoneyWithUnit('1234567890', { unit: 'toman', decimals: 3 }));
console.log('formatMoneyWithUnit(1234567890, { unit: "toman" }):', formatMoneyWithUnit(1234567890, { unit: 'toman' }));
console.log('formatMoneyWithUnit("-12345", { unit: "toman" }):', formatMoneyWithUnit('-12345', { unit: 'toman' }));
console.log('formatMoneyWithUnit("1234567890", { unit: "rial", decimals: 2 }):', formatMoneyWithUnit('1234567890', { unit: 'rial', decimals: 2 }));

console.log('\n=== وزن ===');
console.log('formatWeight(15.375):', formatWeight(15.375));
console.log('formatWeight(15.375, 2):', formatWeight(15.375, 2));
console.log('formatCarat(5):', formatCarat(5));

console.log('\n=== عیار ===');
console.log('formatFineness(750):', formatFineness(750));
console.log('formatKarat(750):', formatKarat(750));
console.log('formatKarat(585):', formatKarat(585));

console.log('\n=== self-test تمام شد ===');
