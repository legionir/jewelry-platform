import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const WORKFLOWS = ['ci.yml', 'migrations-upgrade.yml', 'redis-integration.yml', 'rls-coverage.yml', 'security-gates.yml'];
const read = (f) => readFileSync(join(REPO, '.github/workflows', f), 'utf8');
const pkg = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8'));

test('every workflow gates both push and pull_request on master', () => {
  const actual = readdirSync(join(REPO, '.github/workflows')).filter((f) => f.endsWith('.yml')).sort();
  assert.deepEqual(actual, [...WORKFLOWS].sort());
  for (const f of WORKFLOWS) {
    const src = read(f);
    assert.match(src, /^on:\n\s+push:\n\s+branches: \[main, master\]\n\s+pull_request:\n\s+branches: \[main, master\]/m, `${f} must trigger on push + pull_request to master`);
    assert.match(src, /^\s+runs-on: ubuntu-latest$/m, `${f} must pin a runner`);
    assert.match(src, /^\s+timeout-minutes: \d+$/m, `${f} must bound job time`);
  }
});

test('every static gate script in package.json is wired into a CI workflow', () => {
  const all = WORKFLOWS.map(read).join('\n');
  const gates = Object.keys(pkg.scripts).filter((s) => s.startsWith('check:') || s === 'test:tools' || s === 'lint' || s === 'typecheck' || s === 'test');
  assert.ok(gates.length >= 15, `expected at least 15 gate scripts, got ${gates.length}`);
  for (const gate of gates) {
    assert.ok(new RegExp(`pnpm ${gate}(\\s|$)`).test(all), `gate script "${gate}" is not invoked by any workflow`);
  }
});

test('ci.yml verify job runs the full static gate set in order', () => {
  const ci = read('ci.yml');
  const verify = ci.slice(ci.indexOf('  verify:'), ci.indexOf('  web-build:'));
  for (const gate of ['lint', 'typecheck', 'test', 'check:lines', 'check:context', 'check:a11y', 'check:locale', 'check:env', 'check:colors', 'check:theme', 'check:ds', 'check:obs', 'test:tools']) {
    assert.ok(new RegExp(`run: pnpm ${gate}(\\s|$)`).test(verify), `verify job is missing pnpm ${gate}`);
  }
  assert.match(verify, /NODE_ENV: production/, 'check:env must run under NODE_ENV=production');
  for (const secret of ['JWT_SECRET', 'OTP_SECRET', 'PLATFORM_ADMIN_KEY', 'DOCUMENT_SIGNING_SECRET', 'DATABASE_URL']) {
    assert.ok(verify.includes(secret), `check:env step is missing ${secret}`);
  }
});

test('web-build job builds all six apps and the design-system showcase', () => {
  const ci = read('ci.yml');
  const web = ci.slice(ci.indexOf('  web-build:'), ci.indexOf('  ui-smoke:'));
  const appDirs = readdirSync(join(REPO, 'apps')).filter((d) => d.endsWith('-web')).sort();
  assert.equal(appDirs.length, 6);
  const loop = web.match(/for app in ([^;]+); do/);
  assert.ok(loop, 'web-build must loop over the apps');
  assert.deepEqual(loop[1].trim().split(/\s+/).sort(), appDirs);
  assert.ok(web.includes('test -f "apps/$app/dist/$app/browser/index.html"'), 'each build output must be asserted');
  assert.ok(web.includes('pnpm --filter @jip/design-system-showcase build'), 'showcase build must run in CI');
});

test('database and services jobs run migrations, RLS role and every pg integration suite', () => {
  const ci = read('ci.yml');
  const pg = ci.slice(ci.indexOf('  pg-rls:'));
  assert.ok(pg.includes('DATABASE_URL="$OWNER_URL" pnpm --filter @jip/api migrate'), 'owner migrations must run');
  assert.equal((pg.match(/pnpm --filter @jip\/api migrate/g) || []).length, 2, 'migrations must be applied twice to prove idempotency');
  assert.ok(pg.includes('tools/pg-rls-role.sql'), 'non-superuser role must be created');
  assert.ok(pg.includes('DATABASE_URL: ${{ env.APP_URL }}'));
  const listed = [...pg.matchAll(/src\/(pg\.[a-z.-]+\.integration\.test\.ts)/g)].map((m) => m[1]).sort();
  const onDisk = readdirSync(join(REPO, 'apps/api/src')).filter((f) => /^pg\..*\.integration\.test\.ts$/.test(f) && f !== 'pg.rls-coverage.integration.test.ts').sort();
  assert.deepEqual(listed, onDisk, 'pg-rls job must run exactly the non-RLS-catalog pg integration suites');
  const rls = read('rls-coverage.yml');
  assert.ok(rls.includes('pnpm --filter @jip/api migrate') && rls.includes('src/pg.rls-coverage.integration.test.ts'));
  const redis = read('redis-integration.yml');
  assert.ok(redis.includes('src/redis.shared.integration.test.ts'));
  assert.match(redis, /redis:\n\s+image: redis:/);
});

test('ui-smoke and security-gates jobs exercise the browser and security tooling', () => {
  const ci = read('ci.yml');
  const ui = ci.slice(ci.indexOf('  ui-smoke:'), ci.indexOf('  pg-rls:'));
  assert.ok(ui.includes('pnpm check:responsive'));
  assert.ok(ui.includes('pnpm check:ui'));
  assert.ok(ui.includes('playwright install'));
  const smoke = ui.match(/for app in ([^;]+); do/);
  assert.ok(smoke, 'ui-smoke must build its smoke-tested apps');
  assert.deepEqual(smoke[1].trim().split(/\s+/).sort(), ['consumer-web', 'keifi-web', 'manufacturer-web', 'platform-admin-web', 'retailer-web', 'wholesaler-web']);
  assert.ok(ui.includes('(cd "apps/$app" && ../../node_modules/.bin/ng build)'));
  const sec = read('security-gates.yml');
  for (const cmd of ['node tools/secret-scan.mjs --self-test', 'pnpm check:secrets', 'node tools/audit-gate.mjs --self-test', 'pnpm check:audit']) {
    assert.ok(sec.includes(cmd), `security-gates is missing: ${cmd}`);
  }
});
