/**
 * @jip/formatting — ابزارهای قالب‌بندی مرکزی JIP.
 * تاریخ (میلادی/شمسی)، عدد، پول (ریال/تومان)، وزن و عیار با locale فارسی.
 */

export { formatDate, formatDateTime, formatDateJalali, formatRelative } from './date.ts';
export { formatNumber, formatPercent, toEnglishDigits, toPersianDigits } from './number.ts';
export { formatRial, formatToman, formatMoney, rialToToman, toRialInt } from './money.ts';
export { formatWeight, formatCarat } from './weight.ts';
export { formatFineness, formatKarat } from './purity.ts';
