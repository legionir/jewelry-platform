import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS, validateTheme } from './check-theme-contract.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'theme-contract-'));
  cpSync(join(REPO, 'packages/design-tokens/src/tokens.css'), join(dir, 'packages/design-tokens/src/tokens.css'));
  cpSync(join(REPO, 'packages/design-system-angular/src/foundations/app-theme.scss'), join(dir, 'packages/design-system-angular/src/foundations/app-theme.scss'));
  cpSync(join(REPO, 'docs/licenses'), join(dir, 'docs/licenses'), { recursive: true });
  for (const app of APPS) {
    cpSync(join(REPO, 'apps', app, 'angular.json'), join(dir, 'apps', app, 'angular.json'));
    cpSync(join(REPO, 'apps', app, 'src/styles.scss'), join(dir, 'apps', app, 'src/styles.scss'));
    cpSync(join(REPO, 'apps', app, 'src/index.html'), join(dir, 'apps', app, 'src/index.html'));
    cpSync(join(REPO, 'apps', app, 'src/assets/fonts'), join(dir, 'apps', app, 'src/assets/fonts'), { recursive: true });
  }
  return dir;
}

test('current repository satisfies the theme contract for all six apps', () => {
  assert.deepEqual(validateTheme(REPO), []);
});

test('fixture baseline passes, and dropping a Vazirmatn weight from one app is rejected', () => {
  const dir = fixture();
  try {
    assert.deepEqual(validateTheme(dir), []);
    const cssPath = join(dir, 'apps/retailer-web/src/styles.scss');
    const css = readFileSync(cssPath, 'utf8');
    writeFileSync(cssPath, css.replace(/@font-face\s*\{[^}]*font-weight:\s*600;[^}]*\}/s, ''));
    const problems = validateTheme(dir);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /retailer-web: @font-face for Vazirmatn weight 600 missing/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a missing font file or missing font-display: swap is rejected', () => {
  const dir = fixture();
  try {
    unlinkSync(join(dir, 'apps/keifi-web/src/assets/fonts/Vazirmatn-Bold.woff2'));
    const cssPath = join(dir, 'apps/keifi-web/src/styles.scss');
    writeFileSync(cssPath, readFileSync(cssPath, 'utf8').replace('font-display: swap;', ''));
    const problems = validateTheme(dir);
    assert.ok(problems.some((p) => /keifi-web: missing assets\/fonts\/Vazirmatn-Bold\.woff2/.test(p)));
    assert.ok(problems.some((p) => /font-display: swap/.test(p)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('removing a shared theme layer from angular.json or breaking RTL shell is rejected', () => {
  const dir = fixture();
  try {
    const angularPath = join(dir, 'apps/consumer-web/angular.json');
    const angular = JSON.parse(readFileSync(angularPath, 'utf8'));
    angular.projects['consumer-web'].architect.build.options.styles = ['../../packages/design-tokens/src/tokens.css', 'src/styles.scss'];
    writeFileSync(angularPath, JSON.stringify(angular));
    const indexPath = join(dir, 'apps/consumer-web/src/index.html');
    writeFileSync(indexPath, readFileSync(indexPath, 'utf8').replace('dir="rtl"', 'dir="ltr"'));
    const problems = validateTheme(dir);
    assert.ok(problems.some((p) => /consumer-web: angular\.json styles must be exactly/.test(p)));
    assert.ok(problems.some((p) => /consumer-web: <html dir="rtl"> missing/.test(p)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('theme stylesheet regressions (missing focus-visible, physical left/right, missing token) are rejected', () => {
  const dir = fixture();
  try {
    const themePath = join(dir, 'packages/design-system-angular/src/foundations/app-theme.scss');
    const theme = readFileSync(themePath, 'utf8').replaceAll(':focus-visible', ':focus') + '\n.x { padding-left: 4px; }\n';
    writeFileSync(themePath, theme);
    const tokensPath = join(dir, 'packages/design-tokens/src/tokens.css');
    writeFileSync(tokensPath, readFileSync(tokensPath, 'utf8').replaceAll('--focus-ring-color:', '--focus-ring-color-renamed:'));
    const problems = validateTheme(dir);
    assert.ok(problems.some((p) => /required "focus-visible" rule missing/.test(p)));
    assert.ok(problems.some((p) => /physical left\/right properties/.test(p)));
    assert.ok(problems.some((p) => /tokens\.css: required token --focus-ring-color missing/.test(p)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
