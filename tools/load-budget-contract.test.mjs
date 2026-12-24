import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateLoad, percentile } from '../apps/api/scripts/load-test.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => readFileSync(join(REPO, rel), 'utf8');

test('load-test pass criteria are bound to the SLO budgets (p95 read 300ms, error rate 5%)', () => {
  const slo = read('docs/implementation/slo.md');
  const line = slo.split('\n').find((l) => l.includes('p95 latency <') && l.includes('for reads') && l.includes('for writes'));
  assert.ok(line, 'slo.md must state p95 budgets for reads and writes');
  const readBudget = Number(line.match(/< (\d+)ms for reads/)[1]);
  const writeBudget = Number(line.match(/< (\d+)ms for writes/)[1]);
  assert.equal(readBudget, 300);
  assert.equal(writeBudget, 600);

  const script = read('apps/api/scripts/load-test.mjs');
  assert.ok(script.includes(`argValue('--p95-budget', '${readBudget}')`), 'default p95 budget must equal the read SLO budget');
  assert.ok(script.includes("argValue('--max-error-rate', '0.05')"), 'default max error rate must be 5%');
  assert.ok(script.includes('report.latency_ms.p95 > budget.p95BudgetMs'), 'pass criteria must gate on p95, not only p99');
  assert.ok(script.includes('evaluateLoad(report, budget)'));
});

test('evaluateLoad fails when p95 exceeds the budget or error rate reaches 5%', () => {
  const ok = { error_rate: 0.01, latency_ms: { p95: 250 } };
  assert.deepEqual(evaluateLoad(ok, { maxErrorRate: 0.05, p95BudgetMs: 300 }), { passed: true, reasons: [] });

  const slow = evaluateLoad({ error_rate: 0, latency_ms: { p95: 301 } }, { maxErrorRate: 0.05, p95BudgetMs: 300 });
  assert.equal(slow.passed, false);
  assert.match(slow.reasons.join(' '), /p95 301ms > 300ms/);

  const errors = evaluateLoad({ error_rate: 0.05, latency_ms: { p95: 10 } }, { maxErrorRate: 0.05, p95BudgetMs: 300 });
  assert.equal(errors.passed, false);
  assert.match(errors.reasons.join(' '), /error_rate 0.05 >= 0.05/);

  const writeBudget = evaluateLoad({ error_rate: 0, latency_ms: { p95: 550 } }, { maxErrorRate: 0.05, p95BudgetMs: 600 });
  assert.equal(writeBudget.passed, true);
});

test('percentile interpolation is monotonic and matches nearest ranks', () => {
  const sorted = [10, 20, 30, 40, 100];
  assert.equal(percentile(sorted, 50), 30);
  assert.equal(percentile(sorted, 100), 100);
  assert.equal(percentile(sorted, 0), 10);
  assert.ok(percentile(sorted, 95) <= percentile(sorted, 99));
  assert.equal(percentile([], 95), 0);
});

test('all six apps enforce bundle budgets so a size regression fails ng build in CI', () => {
  const apps = readdirSync(join(REPO, 'apps')).filter((d) => d.endsWith('-web')).sort();
  assert.equal(apps.length, 6);
  for (const app of apps) {
    const cfg = JSON.parse(read(`apps/${app}/angular.json`));
    const project = cfg.projects[app];
    assert.ok(project, `${app}: project entry must exist`);
    const budgets = project.architect.build.configurations.production.budgets;
    assert.ok(Array.isArray(budgets), `${app}: production budgets missing`);
    const initial = budgets.find((b) => b.type === 'initial');
    const style = budgets.find((b) => b.type === 'anyComponentStyle');
    assert.deepEqual([initial.maximumWarning, initial.maximumError], ['500kb', '1mb'], `${app}: initial budget drifted`);
    assert.deepEqual([style.maximumWarning, style.maximumError], ['4kb', '6kb'], `${app}: component style budget drifted`);
    for (const b of [initial, style]) {
      assert.ok(b.maximumError, `${app}: budget must have a hard error cap (warnings alone do not fail CI)`);
    }
  }
});

test('the in-process SLO smoke test and documentation exist alongside the staging load script', () => {
  assert.ok(existsSync(join(REPO, 'apps/api/src/slo.smoke.test.ts')));
  assert.ok(existsSync(join(REPO, 'apps/api/scripts/load-test.mjs')));
  const slo = read('docs/implementation/slo.md');
  for (const endpoint of ['/healthz', '/catalog/public', '/auth/otp/request']) {
    assert.ok(slo.includes(endpoint), `slo.md must list the staging target ${endpoint}`);
  }
});
