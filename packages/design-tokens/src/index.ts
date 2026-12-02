/**
 * @jip/design-tokens — pure TypeScript mirror of the CSS custom properties.
 *
 * Framework-agnostic: no Angular, no DOM, no side effects. Use these values
 * wherever CSS variables are not available (canvas, SVG attrs, e-mail,
 * native mobile, unit tests, documentation).
 *
 * The CSS file (`tokens.css`) remains the single runtime source of truth;
 * this module mirrors it for non-CSS consumers.
 */

export const tokens = {
  color: {
    light: {
      surface: '#ffffff',
      surfaceRaised: '#ffffff',
      surfaceSunken: '#f5f6f8',
      onSurface: '#1a1d21',
      onSurfaceMuted: '#5b6472',
      primary: '#b8860b',
      primaryStrong: '#9a6f08',
      onPrimary: '#ffffff',
      primarySoft: '#fdf3dc',
      secondary: '#2f6f6a',
      secondaryStrong: '#245753',
      onSecondary: '#ffffff',
      secondarySoft: '#e2f0ee',
      success: '#1f7a3d',
      onSuccess: '#ffffff',
      successSoft: '#e3f4e9',
      warning: '#b26a00',
      onWarning: '#ffffff',
      warningSoft: '#fdf0dc',
      danger: '#c0392b',
      onDanger: '#ffffff',
      dangerSoft: '#fbe7e4',
      border: '#dfe3e8',
      borderStrong: '#c3cad3',
      muted: '#8a929e',
      overlay: 'rgb(0 0 0 / 0.45)',
    },
    dark: {
      surface: '#14171b',
      surfaceRaised: '#1c2026',
      surfaceSunken: '#0f1215',
      onSurface: '#e8eaed',
      onSurfaceMuted: '#a2abb7',
      primary: '#e0b23c',
      primaryStrong: '#f0c65a',
      onPrimary: '#1a1405',
      primarySoft: '#2e2610',
      secondary: '#5fb3ac',
      secondaryStrong: '#7fcbc4',
      onSecondary: '#08201e',
      secondarySoft: '#12302d',
      success: '#4caf6e',
      onSuccess: '#06210f',
      successSoft: '#14301e',
      warning: '#e0a23c',
      onWarning: '#241705',
      warningSoft: '#2f2410',
      danger: '#ef6b5c',
      onDanger: '#2a0a06',
      dangerSoft: '#33150f',
      border: '#2c323a',
      borderStrong: '#3d454f',
      muted: '#7d8794',
      overlay: 'rgb(0 0 0 / 0.6)',
    },
  },

  typography: {
    fontFamily: {
      fa: '"Vazirmatn", "Vazir", "IRANSans", "Segoe UI", Tahoma, sans-serif',
      latin: '"Inter", "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      mono: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
      base: '"Vazirmatn", "Vazir", "IRANSans", "Segoe UI", Tahoma, sans-serif',
    },
    fontSize: {
      xs: '0.75rem',
      sm: '0.875rem',
      md: '1rem',
      lg: '1.125rem',
      xl: '1.25rem',
      '2xl': '1.5rem',
      '3xl': '1.875rem',
      '4xl': '2.25rem',
    },
    lineHeight: {
      none: '1',
      tight: '1.3',
      heading: '1.45',
      body: '1.8',
      relaxed: '1.9',
    },
    fontWeight: {
      regular: 400,
      medium: 500,
      semibold: 600,
      bold: 700,
    },
    letterSpacing: {
      normal: '0',
      wide: '0.02em',
    },
  },

  spacing: {
    '0': '0',
    px: '1px',
    '0-5': '0.125rem',
    '1': '0.25rem',
    '2': '0.5rem',
    '3': '0.75rem',
    '4': '1rem',
    '5': '1.25rem',
    '6': '1.5rem',
    '8': '2rem',
    '10': '2.5rem',
    '12': '3rem',
    '16': '4rem',
    '20': '5rem',
    '24': '6rem',
  },

  radius: {
    none: '0',
    sm: '0.25rem',
    md: '0.5rem',
    lg: '0.75rem',
    xl: '1rem',
    '2xl': '1.5rem',
    full: '9999px',
  },

  shadow: {
    none: 'none',
    sm: '0 1px 2px rgb(0 0 0 / 0.06), 0 1px 3px rgb(0 0 0 / 0.08)',
    md: '0 4px 6px rgb(0 0 0 / 0.06), 0 10px 15px rgb(0 0 0 / 0.08)',
    lg: '0 10px 15px rgb(0 0 0 / 0.08), 0 24px 40px rgb(0 0 0 / 0.12)',
  },

  zIndex: {
    base: 0,
    raised: 10,
    sticky: 100,
    header: 200,
    drawer: 300,
    dropdown: 400,
    overlay: 500,
    modal: 600,
    toast: 700,
    tooltip: 800,
  },

  motion: {
    duration: {
      instant: '0ms',
      fast: '150ms',
      normal: '250ms',
      slow: '400ms',
    },
    easing: {
      standard: 'cubic-bezier(0.2, 0, 0, 1)',
      decelerate: 'cubic-bezier(0, 0, 0, 1)',
      accelerate: 'cubic-bezier(0.3, 0, 1, 1)',
      spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    },
  },

  layout: {
    maxWidth: '1440px',
    contentMaxWidth: '960px',
    gutter: '1rem',
    gridColumns: 12,
    sidebarWidth: '260px',
    headerHeight: '64px',
  },

  border: {
    width: {
      thin: '1px',
      thick: '2px',
    },
  },

  focusRing: {
    width: '2px',
    offset: '2px',
  },
} as const;

export type Tokens = typeof tokens;
export type ColorTheme = keyof Tokens['color'];
export type SemanticColor = keyof Tokens['color']['light'];
export type SpacingScale = keyof Tokens['spacing'];
export type RadiusScale = keyof Tokens['radius'];
export type ZLayer = keyof Tokens['zIndex'];

/** Convenience accessor: `color('primary', 'dark')`. */
export function color(name: SemanticColor, theme: ColorTheme = 'light'): string {
  return tokens.color[theme][name];
}

/** Convenience accessor: `space('4')` -> `1rem`. */
export function space(step: SpacingScale): string {
  return tokens.spacing[step];
}

/** Convenience accessor: `z('modal')` -> `600`. */
export function z(layer: ZLayer): number {
  return tokens.zIndex[layer];
}

/** Flat list of every CSS custom property name declared in tokens.css. */
export const cssVariableNames = {
  color: Object.keys(tokens.color.light).map((k) => `--color-${kebab(k)}`),
  typography: [
    ...Object.keys(tokens.typography.fontFamily).map((k) => `--font-family-${kebab(k)}`),
    ...Object.keys(tokens.typography.fontSize).map((k) => `--font-size-${kebab(k)}`),
    ...Object.keys(tokens.typography.lineHeight).map((k) => `--line-height-${kebab(k)}`),
    ...Object.keys(tokens.typography.fontWeight).map((k) => `--font-weight-${kebab(k)}`),
    ...Object.keys(tokens.typography.letterSpacing).map((k) => `--letter-spacing-${kebab(k)}`),
  ],
  spacing: Object.keys(tokens.spacing).map((k) => `--space-${k}`),
  radius: Object.keys(tokens.radius).map((k) => `--radius-${kebab(k)}`),
  shadow: Object.keys(tokens.shadow).map((k) => `--shadow-${kebab(k)}`),
  zIndex: Object.keys(tokens.zIndex).map((k) => `--z-${kebab(k)}`),
  motion: [
    ...Object.keys(tokens.motion.duration).map((k) => `--motion-duration-${kebab(k)}`),
    ...Object.keys(tokens.motion.easing).map((k) => `--motion-easing-${kebab(k)}`),
  ],
  layout: Object.keys(tokens.layout).map((k) => `--layout-${kebab(k)}`),
} as const;

function kebab(value: string): string {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

export default tokens;
