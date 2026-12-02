# @jip/design-system-angular

Angular design system for the Jewelry Industry Platform (JIP).

## Layers

- **Foundations** (`src/foundations/`)
  - `theme.ts` — `Theme` (`light` | `dark`), semantic color accessor `getColor(token, theme)`.
  - `rtl.ts` — `dir=rtl` constants, logical-property helpers (`margin-inline-start/end`, `padding-inline-start/end`, `text-align: start/end`).
  - `tokens.ts` — re-export of `@jip/design-tokens`.
- **Primitives** (`src/primitives/`)
  - `jip-button` — variants `primary | secondary | danger | ghost`, sizes `sm | md | lg`, `disabled`, token-based focus ring.
  - `jip-icon-button` — icon-only button with the same variants/sizes.
  - `jip-text` — typography with token font-size / weight / line-height.
  - `jip-divider` — horizontal / vertical separator.
  - `jip-surface` — surface / on-surface container (`none | raised | sunken`).
  - `jip-stack` — flex stack with token spacing.
  - `jip-grid` — 12-column responsive grid.

## Rules

1. No raw colors in components — only semantic tokens (`var(--color-*)`).
2. No raw spacing — only `var(--space-*)`.
3. RTL-first: use CSS logical properties, never `left`/`right` for spacing.
4. Every file stays under 600 lines.

## Usage

```ts
import { ButtonComponent, getColor, rtlDir } from '@jip/design-system-angular';
```

Import the token stylesheet once per app:

```css
@import '@jip/design-tokens/tokens.css';
```
