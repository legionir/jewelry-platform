/**
 * 3.3 — پیکربندی محیط پروداکشن شش اپ: same-origin/runtime config، بدون localhost.
 * ورودی‌ها فایل‌های واقعی مخزن‌اند؛ جایگزینی environment.prod در angular.json هم بررسی می‌شود.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../../..');
const apps = ['consumer-web', 'keifi-web', 'manufacturer-web', 'platform-admin-web', 'retailer-web', 'wholesaler-web'];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|html)$/.test(name) && !name.endsWith('.spec.ts')) out.push(p);
  }
  return out;
}

describe('پیکربندی پروداکشن شش اپ (3.3)', () => {
  it.each(apps)('%s: environment.prod.ts same-origin و runtime-config است و localhost ندارد', (app) => {
    const prodEnv = join(root, 'apps', app, 'src/environments/environment.prod.ts');
    expect(existsSync(prodEnv)).toBe(true);
    const source = readFileSync(prodEnv, 'utf8');
    expect(source).toMatch(/production:\s*true/);
    expect(source).toContain('__JIP_CONFIG__');
    expect(source).not.toMatch(/localhost|127\.0\.0\.1/);
  });

  it('هیچ فایل src شش اپ (به‌جز environment.ts توسعه) localhost ندارد', () => {
    const offenders: string[] = [];
    for (const app of apps) {
      for (const file of walk(join(root, 'apps', app, 'src'))) {
        if (file.endsWith(join('environments', 'environment.ts'))) continue;
        if (/localhost|127\.0\.0\.1/.test(readFileSync(file, 'utf8'))) offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('angular.json هر شش اپ در configuration پروداکشن environment.prod.ts را جایگزین می‌کند', () => {
    for (const app of apps) {
      const angular = JSON.parse(readFileSync(join(root, 'apps', app, 'angular.json'), 'utf8')) as {
        projects: Record<string, { architect?: { build?: { configurations?: Record<string, { fileReplacements?: { replace: string; with: string }[] }> } } }>;
      };
      const project = Object.values(angular.projects)[0];
      const prod = project?.architect?.build?.configurations?.production;
      expect(prod, app).toBeDefined();
      const replacements = prod?.fileReplacements ?? [];
      expect(replacements.some((r) => r.with.endsWith('environment.prod.ts')), app).toBe(true);
    }
  });
});
