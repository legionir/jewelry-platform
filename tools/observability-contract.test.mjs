import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateObservability } from './observability-contract.mjs';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const FILES = [
  'ops/observability/alerts.json',
  'ops/observability/dashboard.json',
  'apps/api/src/contexts/ops/observability.ts',
  'apps/api/src/routes/health.ts',
  'docs/implementation/slo.md',
  'docs/runbooks/incident.md',
];

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'obs-contract-'));
  for (const f of FILES) {
    cpSync(join(REPO, f), join(dir, f), { recursive: false });
  }
  return dir;
}
const readJson = (dir, f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
const writeJson = (dir, f, data) => writeFileSync(join(dir, f), JSON.stringify(data, null, 2));

test('the repository observability contract is satisfied (alerts + dashboard ↔ real metrics, SLO, runbook)', () => {
  const result = validateObservability(REPO);
  assert.deepEqual(result.errors, []);
  assert.equal(result.ok, true);
  // واقعیت کد: دو متریک و دو probe
  const alerts = readJson(REPO, 'ops/observability/alerts.json').alerts;
  assert.ok(alerts.some((a) => a.name === 'JipHighErrorRate' && a.metric === 'http_requests_total' && a.severity === 'S2'));
  assert.ok(alerts.some((a) => a.name === 'JipReadLatencyBudgetHigh' && a.threshold === 300));
  assert.ok(alerts.some((a) => a.name === 'JipReadinessFailing' && a.probe === '/readyz' && a.severity === 'S1'));
  const obs = readFileSync(join(REPO, 'apps/api/src/contexts/ops/observability.ts'), 'utf8');
  assert.ok(obs.includes("registry.increment('http_requests_total'"));
  assert.ok(obs.includes("registry.observeDuration('http_request_duration_ms'"));
});

test('an alert referencing a metric that the API does not emit is rejected', () => {
  const dir = fixture();
  try {
    const alerts = readJson(dir, 'ops/observability/alerts.json');
    alerts.alerts[0].metric = 'http_requests_imaginary';
    alerts.alerts[0].expression = 'rate(http_requests_imaginary{status=~"5.."}[5m]) > 0.05';
    writeJson(dir, 'ops/observability/alerts.json', alerts);
    const result = validateObservability(dir);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((e) => e.includes('http_requests_imaginary')), result.errors.join('\n'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('thresholds looser than the SLO budget and missing runbook sections are rejected', () => {
  const dir = fixture();
  try {
    const alerts = readJson(dir, 'ops/observability/alerts.json');
    alerts.alerts.find((a) => a.name === 'JipReadLatencyBudgetHigh').threshold = 900;
    alerts.alerts.find((a) => a.name === 'JipHighErrorRate').threshold = 0.2;
    alerts.alerts.find((a) => a.name === 'JipRateLimitedSpike').runbook = 'docs/runbooks/incident.md#nowhere';
    for (const name of ['JipHighErrorRate', 'JipReadLatencyBudgetHigh', 'JipWriteLatencyBudgetHigh', 'JipRateLimitedSpike']) {
      alerts.alerts.find((a) => a.name === name).runbook = `docs/runbooks/incident.md#${name.toLowerCase()}`;
    }
    writeJson(dir, 'ops/observability/alerts.json', alerts);
    const result = validateObservability(dir);
    assert.equal(result.ok, false);
    const text = result.errors.join('\n');
    assert.match(text, /JipReadLatencyBudgetHigh: آستانه 900 از بودجهٔ SLO/);
    assert.match(text, /JipHighErrorRate: آستانهٔ نرخ خطا/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('an alert without a matching incident.md section or with a duplicate name is rejected', () => {
  const dir = fixture();
  try {
    const alerts = readJson(dir, 'ops/observability/alerts.json');
    alerts.alerts.push({ ...alerts.alerts[0], severity: 'S9' });
    writeJson(dir, 'ops/observability/alerts.json', alerts);
    const incident = readFileSync(join(dir, 'docs/runbooks/incident.md'), 'utf8').replace('### JipReadinessFailing', '### JipReadiness');
    writeFileSync(join(dir, 'docs/runbooks/incident.md'), incident);
    const result = validateObservability(dir);
    assert.equal(result.ok, false);
    const text = result.errors.join('\n');
    assert.match(text, /نام تکراری/);
    assert.match(text, /شدت نامعتبر \(S9\)/);
    assert.match(text, /بخش ### JipReadinessFailing/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a dashboard missing readiness coverage or linking an unknown alert is rejected', () => {
  const dir = fixture();
  try {
    const dashboard = readJson(dir, 'ops/observability/dashboard.json');
    dashboard.panels = dashboard.panels.filter((p) => p.id !== 1);
    dashboard.alerts = dashboard.alerts.filter((a) => a !== 'JipRateLimitedSpike').concat('JipGhostAlert');
    writeJson(dir, 'ops/observability/dashboard.json', dashboard);
    const result = validateObservability(dir);
    assert.equal(result.ok, false);
    const text = result.errors.join('\n');
    assert.match(text, /پوشش پنل برای «readyz»/);
    assert.match(text, /هشدار ناشناخته JipGhostAlert/);
    assert.match(text, /هشدار JipRateLimitedSpike در فهرست alerts داشبورد نیست/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
