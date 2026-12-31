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
      background: '#fff8f0',
      surfaceSunken: '#fbf3e5',
      onSurface: '#1a1a1a',
      onSurfaceMuted: '#4d4635',
      primary: '#735c00',
      primaryStrong: '#554300',
      onPrimary: '#ffffff',
      primarySoft: '#fbf6e8',
      primaryFixed: '#ffe088',
      onPrimaryFixed: '#241a00',
      primaryContainer: '#d4af37',
      onPrimaryContainer: '#554300',
      secondary: '#5f5e5e',
      secondaryStrong: '#474746',
      onSecondary: '#ffffff',
      secondarySoft: '#e2dfde',
      tertiary: '#415ba4',
      tertiarySoft: '#dbe1ff',
      onTertiarySoft: '#254188',
      info: '#1d4ed8',
      onInfo: '#ffffff',
      infoSoft: '#e8eeff',
      onInfoSoft: '#1e3a8a',
      success: '#166534',
      onSuccess: '#ffffff',
      successSoft: '#e8f5ec',
      onSuccessSoft: '#14532d',
      warning: '#8a5300',
      onWarning: '#ffffff',
      warningSoft: '#fdf1dd',
      onWarningSoft: '#5c3b00',
      danger: '#ba1a1a',
      onDanger: '#ffffff',
      dangerSoft: '#ffdad6',
      onDangerSoft: '#93000a',
      border: '#e7dfce',
      borderStrong: '#d0c5af',
      borderSubtle: '#e0e0e0',
      authFooterBg: '#fbf3e5',
      authFooterBorder: '#e0e0e0',
      authFooterFg: '#4d4635',
      muted: '#666666',
      overlay: 'rgb(0 0 0 / 0.45)',
    },
    dark: {
      surface: '#1a1814',
      surfaceRaised: '#24211b',
      background: '#100e0b',
      surfaceSunken: '#14120e',
      onSurface: '#f2ede2',
      onSurfaceMuted: '#cbbfa6',
      primary: '#e9c349',
      primaryStrong: '#ffe088',
      onPrimary: '#241a00',
      primarySoft: '#2c2512',
      primaryFixed: '#ffe088',
      onPrimaryFixed: '#241a00',
      primaryContainer: '#d4af37',
      onPrimaryContainer: '#241a00',
      secondary: '#c8c6c5',
      secondaryStrong: '#e5e2e1',
      onSecondary: '#1c1b1b',
      secondarySoft: '#333130',
      tertiary: '#b4c5ff',
      tertiarySoft: '#1c2748',
      onTertiarySoft: '#dbe1ff',
      info: '#97b0ff',
      onInfo: '#0b1c3d',
      infoSoft: '#1c2748',
      onInfoSoft: '#dbe6ff',
      success: '#6fcf8e',
      onSuccess: '#0f2b18',
      successSoft: '#14261a',
      onSuccessSoft: '#b7f0c8',
      warning: '#f2c14e',
      onWarning: '#2b1f05',
      warningSoft: '#3a2d10',
      onWarningSoft: '#ffe0a3',
      danger: '#ffb4ab',
      onDanger: '#40100c',
      dangerSoft: '#3a1210',
      onDangerSoft: '#ffdad6',
      border: '#3a352b',
      borderStrong: '#564f40',
      borderSubtle: '#463f33',
      authFooterBg: '#343027',
      authFooterBorder: '#d0c5af',
      authFooterFg: '#eae1d4',
      muted: '#a89e8a',
      overlay: 'rgb(6 4 1 / 0.65)',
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
      '3xl': '2rem',
      '4xl': '2.5rem',
    },
    lineHeight: {
      none: '1',
      tight: '1.3',
      heading: '1.45',
      headingMd: '2rem',
      headlineLg: '2.5rem',
      headlineSm: '1.75rem',
      labelMd: '1rem',
      bodySm: '1rem',
      labelLg: '1.25rem',
      relaxedSm: 1.625,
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
      tight: '-0.01em',
      tighter: '-0.02em',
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
    '3-5': '0.875rem',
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
    md: '0.375rem',
    lg: '0.5rem',
    xl: '0.75rem',
    '2xl': '1rem',
    full: '9999px',
  },

  shadow: {
    none: 'none',
    sm: '0 1px 2px rgb(60 45 10 / 0.05), 0 1px 3px rgb(60 45 10 / 0.07)',
    md: '0 4px 8px rgb(60 45 10 / 0.06), 0 12px 24px rgb(60 45 10 / 0.08)',
    lg: '0 12px 20px rgb(60 45 10 / 0.08), 0 28px 48px rgb(60 45 10 / 0.14)',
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
      medium: '200ms',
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
