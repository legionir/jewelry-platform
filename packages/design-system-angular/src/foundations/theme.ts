/**
 * @jip/design-system-angular — Foundations: theme
 *
 * Theme type (light/dark) and semantic color accessor.
 * Colors are consumed through CSS custom properties; this module
 * mirrors the token names for TypeScript consumers.
 */

import type { SemanticColor, ColorTheme } from '@jip/design-tokens';

export type Theme = 'light' | 'dark';

export type SemanticColorToken = SemanticColor;

/**
 * Resolve a semantic color token for a given theme.
 * Returns the CSS custom property name that components should use.
 * Example: getColor('primary', 'dark') -> 'var(--color-primary)'
 */
export function getColor(token: SemanticColorToken, theme: Theme = 'light'): string {
  return `var(--color-${kebab(token)})`;
}

/**
 * Resolve the surface color token for a theme.
 */
export function getSurface(theme: Theme = 'light'): string {
  return theme === 'dark' ? 'var(--color-surface-raised)' : 'var(--color-surface)';
}

/**
 * Resolve the on-surface (text) color token for a theme.
 */
export function getOnSurface(theme: Theme = 'light'): string {
  return 'var(--color-on-surface)';
}

function kebab(value: string): string {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}