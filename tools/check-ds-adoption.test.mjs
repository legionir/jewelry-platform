import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASELINE_PATH, checkAgainstBaseline, readBaseline, scanRawTables } from './check-ds-adoption.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));

function fixture(tables) {
  const dir = mkdtempSync(join(tmpdir(), 'ds-adoption-'));
  mkdirSync(join(dir, 'tools'), { recursive: true });
  mkdirSync(join(dir, 'apps/retailer-web/src/app/pages/catalog'), { recursive: true });
  for (const [name, body] of Object.entries(tables)) {
    writeFileSync(join(dir, 'apps/retailer-web/src/app/pages/catalog', name), body);
  }
  return dir;
}

test('current repository matches the pinned DS adoption baseline (zero raw tables)', () => {
  const baseline = readBaseline(REPO).rawTables;
  assert.deepEqual(baseline, {}, 'all pages migrated: baseline must stay empty');
  assert.deepEqual(scanRawTables(REPO), {}, 'no page may reintroduce a raw <table>');
  assert.deepEqual(checkAgainstBaseline(scanRawTables(REPO), baseline), []);
});

test('a new raw <table> in an unlisted page is rejected', () => {
  const dir = fixture({ 'new-page.component.ts': '<table class="tbl"><tr><td>x</td></tr></table>' });
  const problems = checkAgainstBaseline(scanRawTables(dir), {});
  assert.equal(problems.length, 1);
  assert.match(problems[0], /new raw <table>.*new-page/);
  rmSync(dir, { recursive: true, force: true });
});

test('an extra raw <table> in a listed page is rejected', () => {
  const dir = fixture({ 'catalog.component.ts': '<table></table><table></table>' });
  const problems = checkAgainstBaseline(scanRawTables(dir), { 'apps/retailer-web/src/app/pages/catalog/catalog.component.ts': 1 });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /increased.*1 → 2/);
  rmSync(dir, { recursive: true, force: true });
});

test('migrating a table off the raw list passes only when the baseline is lowered too', () => {
  const dir = fixture({ 'catalog.component.ts': '<jip-table></jip-table>' });
  const key = 'apps/retailer-web/src/app/pages/catalog/catalog.component.ts';
  assert.deepEqual(checkAgainstBaseline(scanRawTables(dir), {}), []);
  const stale = checkAgainstBaseline(scanRawTables(dir), { [key]: 1 });
  assert.equal(stale.length, 1);
  assert.match(stale[0], /stale baseline.*lower it/);
  rmSync(dir, { recursive: true, force: true });
});

test('the gate reads the baseline from tools/ds-adoption-baseline.json', () => {
  const dir = fixture({ 'catalog.component.ts': '<table></table>' });
  mkdirSync(join(dir, 'tools'), { recursive: true });
  writeFileSync(join(dir, BASELINE_PATH), JSON.stringify({ rawTables: { 'apps/retailer-web/src/app/pages/catalog/catalog.component.ts': 1 } }));
  assert.equal(readBaseline(dir).rawTables['apps/retailer-web/src/app/pages/catalog/catalog.component.ts'], 1);
  rmSync(dir, { recursive: true, force: true });
});
