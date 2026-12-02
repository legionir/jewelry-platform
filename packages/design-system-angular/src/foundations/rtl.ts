/**
 * @jip/design-system-angular — Foundations: RTL
 *
 * RTL layout constants and logical-property helpers.
 * All components should use logical properties (margin-inline-start/end,
 * padding-inline-start/end, text-align: start/end) so the same CSS works
 * for both LTR and RTL layouts.
 */

export const DIR_RTL = 'rtl';
export const DIR_LTR = 'ltr';

/**
 * CSS logical property names for RTL-aware spacing.
 * Use these keys when applying margin/padding in component styles.
 */
export const rtlProp = {
  marginStart: 'margin-inline-start',
  marginEnd: 'margin-inline-end',
  paddingStart: 'padding-inline-start',
  paddingEnd: 'padding-inline-end',
  borderStart: 'border-inline-start',
  borderEnd: 'border-inline-end',
} as const;

/**
 * Text-align values that flip correctly in RTL.
 */
export const rtlAlign = {
  start: 'start',
  end: 'end',
  left: 'left',
  right: 'right',
} as const;

/**
 * Returns the dir attribute value for RTL.
 */
export function rtlDir(): string {
  return DIR_RTL;
}

/**
 * Returns the dir attribute value for LTR.
 */
export function ltrDir(): string {
  return DIR_LTR;
}