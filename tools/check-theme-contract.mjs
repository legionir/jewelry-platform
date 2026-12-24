#!/usr/bin/env node
/**
 * Theme-layer contract gate (item 3.2): proves that every one of the six apps
 * wires the shared theme layer (tokens → animations → app-theme → app styles),
 * loads real Vazirmatn weights 400/500/600/700 with font-display: swap, and
 * that the RTL/runtime shell (html lang/dir, theme-color, preload) is present.
 *
 * Usage: node tools/check-theme-contract.mjs [root]
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const APPS = [
  'consumer-web',
  'retailer-web',
  'wholesaler-web',
  'manufacturer-web',
  'keifi-web',
  'platform-admin-web',
];

export const REQUIRED_STYLE_LAYERS = [
  'packages/design-tokens/src/tokens.css',
  'packages/design-system-angular/src/foundations/animations.scss',
  'packages/design-system-angular/src/foundations/app-theme.scss',
  'src/styles.scss',
];

export const REQUIRED_WEIGHTS = [400, 500, 600, 700];

/** Theme selectors that must exist in app-theme.scss (card, form, button, table, alert, loading, focus, responsive, reduced motion, RTL). */
export const REQUIRED_THEME_SELECTORS = [
  ['card', /body\.jip-app\s+\.card\b/],
  ['form input', /body\.jip-app\s+input/],
  ['form aria-invalid', /aria-invalid="true"/],
  ['button primary', /body\.jip-app\s+\.btn-primary\b/],
  ['button disabled', /btn-primary:disabled|button:disabled/],
  ['table', /body\.jip-app\s+\.tbl\b/],
  ['table mobile scroll', /overflow-x:\s*auto/],
  ['alert error', /body\.jip-app\s+\.alert-error\b/],
  ['loading', /body\.jip-app\s+\.loading\b/],
  ['focus-visible', /:focus-visible/],
  ['responsive breakpoint', /@media\s*\(max-width:\s*\d+px\)/],
  ['reduced motion', /@media\s*\(prefers-reduced-motion:\s*reduce\)/],
];

function read(path) {
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

export function validateApp(root, app) {
  const problems = [];
  const base = join(root, 'apps', app);

  const angularPath = join(base, 'angular.json');
  if (!existsSync(angularPath)) {
    problems.push(`${app}: angular.json missing`);
    return problems;
  }
  const angular = JSON.parse(read(angularPath));
  const styles = angular.projects?.[app]?.architect?.build?.options?.styles ?? [];
  const styleList = styles.map((entry) => (typeof entry === 'string' ? entry : entry?.input ?? ''));
  const expectedPaths = REQUIRED_STYLE_LAYERS.map((layer) => (layer.startsWith('src/') ? layer : join('..', '..', layer)));
  if (JSON.stringify(styleList) !== JSON.stringify(expectedPaths)) {
    problems.push(`${app}: angular.json styles must be exactly [${expectedPaths.join(', ')}], got [${styleList.join(', ')}]`);
  }

  const appCss = read(join(base, 'src/styles.scss'));
  for (const weight of REQUIRED_WEIGHTS) {
    const block = appCss.match(new RegExp(`@font-face\\s*\\{[^}]*font-weight:\\s*${weight}\\s*;[^}]*\\}`, 's'))?.[0] ?? '';
    if (!block) {
      problems.push(`${app}: @font-face for Vazirmatn weight ${weight} missing`);
      continue;
    }
    if (!/font-display:\s*swap/.test(block)) problems.push(`${app}: weight ${weight} must declare font-display: swap`);
    const url = block.match(/url\(['"]?([^'")]+\.woff2)['"]?\)/)?.[1];
    if (!url) problems.push(`${app}: weight ${weight} has no woff2 src`);
    else if (!existsSync(join(base, 'src', url))) problems.push(`${app}: font file ${url} referenced by weight ${weight} does not exist`);
  }
  if (!/direction:\s*rtl/.test(appCss)) problems.push(`${app}: app styles must pin direction: rtl`);

  const index = read(join(base, 'src/index.html'));
  if (!/<html\b[^>]*lang="fa"/.test(index)) problems.push(`${app}: <html lang="fa"> missing`);
  if (!/<html\b[^>]*dir="rtl"/.test(index)) problems.push(`${app}: <html dir="rtl"> missing`);
  if (!/<meta\s+name="theme-color"/.test(index)) problems.push(`${app}: meta theme-color missing`);
  if (!/rel="preload"[^>]*Vazirmatn-Regular\.woff2[^>]*as="font"/.test(index)) problems.push(`${app}: regular Vazirmatn font is not preloaded`);

  const fontsDir = join(base, 'src/assets/fonts');
  const fontFiles = existsSync(fontsDir) ? readdirSync(fontsDir) : [];
  for (const w of ['Regular', 'Medium', 'SemiBold', 'Bold']) {
    if (!fontFiles.includes(`Vazirmatn-${w}.woff2`)) problems.push(`${app}: missing assets/fonts/Vazirmatn-${w}.woff2`);
  }
  return problems;
}

export function validateTheme(root) {
  const problems = [];
  for (const app of APPS) problems.push(...validateApp(root, app));
  const theme = read(join(root, 'packages/design-system-angular/src/foundations/app-theme.scss'));
  for (const [label, pattern] of REQUIRED_THEME_SELECTORS) {
    if (!pattern.test(theme)) problems.push(`app-theme.scss: required "${label}" rule missing`);
  }
  const physical = /(?:^|[\s;{])(?:left|right)\s*:|\b(?:padding|margin|border|inset|scroll-margin|scroll-padding)-(?:left|right)\b\s*:|\b(?:text-align|float|clear)\s*:\s*(?:left|right)\b/m;
  if (physical.test(theme)) problems.push('app-theme.scss: physical left/right properties found; use logical properties (inline-start/end)');
  const tokens = read(join(root, 'packages/design-tokens/src/tokens.css'));
  for (const token of ['--color-surface', '--color-on-surface', '--color-border', '--color-danger', '--focus-ring-color', '--motion-duration-fast']) {
    if (!tokens.includes(token + ':')) problems.push(`tokens.css: required token ${token} missing`);
  }
  if (!existsSync(join(root, 'docs/licenses/Vazirmatn-OFL.txt'))) problems.push('docs/licenses/Vazirmatn-OFL.txt missing (self-hosted font license)');
  return problems;
}

function main() {
  const root = process.argv[2] ?? '.';
  const problems = validateTheme(root);
  if (problems.length > 0) {
    console.error(`Theme contract check failed: ${problems.length} problem(s).`);
    for (const p of problems) console.error(' - ' + p);
    process.exit(1);
  }
  console.log(`Theme contract check passed: ${APPS.length} apps wired to shared tokens/theme, 4 font weights each, RTL shell verified.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
