/**
 * @jip/design-system-angular — Foundations: tokens
 *
 * Re-exports everything from @jip/design-tokens so Angular components
 * import from a single local path.
 */

export * from '@jip/design-tokens';
export { tokens, color, space, z } from '@jip/design-tokens';
export type {
  Tokens,
  ColorTheme,
  SemanticColor,
  SpacingScale,
  RadiusScale,
  ZLayer,
} from '@jip/design-tokens';