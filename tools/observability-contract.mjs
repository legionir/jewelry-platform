#!/usr/bin/env node
/**
 * قرارداد مشاهده‌پذیری (۴.۲، QLT-04).
 * قواعد هشدار و پنل‌های داشبورد را در برابر متریک‌های واقعاً ثبت‌شده،
 * probeهای واقعی، بودجه‌های SLO و بخش‌های runbook اعتبارسنجی می‌کند.
 *
 *   node tools/observability-contract.mjs [root]
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const SEVERITIES = new Set(['S1', 'S2', 'S3']);

function read(root, rel) {
  const file = join(root, rel);
  if (!existsSync(file)) throw new Error(`فایل لازم نیست: ${rel}`);
  return readFileSync(file, 'utf8');
}

/** نام sampleهای متریک که observability.ts واقعاً تولید می‌کند. */
export function emittedMetrics(root) {
  const src = read(root, 'apps/api/src/contexts/ops/observability.ts');
  const names = new Set();
  const base = new Set();
  for (const match of src.matchAll(/registry\s*\.\s*(increment|setGauge|observeDuration)\s*\(\s*'([a-z0-9_]+)'/g)) {
    if (match[1] === 'observeDuration') {
      names.add(`${match[2]}_sum`);
      names.add(`${match[2]}_count`);
      names.add(`${match[2]}_max`);
    } else {
      names.add(match[2]);
    }
    base.add(match[2]);
  }
  return { samples: names, base };
}

/** probeهایی که مسیرهای API واقعاً سرو می‌کنند. */
export function knownProbes(root) {
  const src = read(root, 'apps/api/src/routes/health.ts');
  const probes = new Set();
  for (const match of src.matchAll(/app\.get\(\s*'\/([a-z-]+)'/g)) probes.add(`/${match[1]}`);
  return probes;
}

/** بودجه‌های عددی SLO از سند. */
export function sloBudgets(root) {
  const doc = read(root, 'docs/implementation/slo.md');
  const line = doc.split('\n').find((l) => l.includes('p95 latency <') && l.includes('for reads') && l.includes('for writes'));
  const readMs = line?.match(/< (\d+)ms for reads/);
  const writeMs = line?.match(/< (\d+)ms for writes/);
  if (!readMs || !writeMs) throw new Error('بودجهٔ p95 خواندن/نوشتن در docs/implementation/slo.md یافت نشد');
  return { readMs: Number(readMs[1]), writeMs: Number(writeMs[1]) };
}

export function validateObservability(rootArg) {
  const root = resolve(rootArg);
  const errors = [];
  const fail = (message) => errors.push(message);

  let alerts;
  let dashboard;
  let emitted;
  let probes;
  let budgets;
  let incident;
  try {
    alerts = JSON.parse(read(root, 'ops/observability/alerts.json'));
    dashboard = JSON.parse(read(root, 'ops/observability/dashboard.json'));
    emitted = emittedMetrics(root);
    probes = knownProbes(root);
    budgets = sloBudgets(root);
    incident = read(root, 'docs/runbooks/incident.md');
  } catch (error) {
    return { ok: false, errors: [String(error instanceof Error ? error.message : error)] };
  }

  if (alerts.version !== 1) fail('alerts.json: version باید ۱ باشد');
  if (!Array.isArray(alerts.alerts) || alerts.alerts.length === 0) {
    fail('alerts.json: دستکم یک هشدار لازم است');
    alerts.alerts = [];
  }

  const names = new Set();
  for (const alert of alerts.alerts) {
    const label = alert?.name ?? '<بی‌نام>';
    if (typeof alert?.name !== 'string' || !/^[A-Z][A-Za-z0-9]+$/.test(alert.name)) {
      fail(`هشدار ${label}: نام باید PascalCase باشد`);
    } else if (names.has(alert.name)) {
      fail(`هشدار ${label}: نام تکراری است`);
    } else {
      names.add(alert.name);
    }
    if (!SEVERITIES.has(alert?.severity)) fail(`هشدار ${label}: شدت نامعتبر (${alert?.severity})`);
    if (typeof alert?.expression !== 'string' || alert.expression.length < 10) fail(`هشدار ${label}: expression لازم است`);
    if (typeof alert?.for !== 'string' || !/^\d+(s|m|h)$/.test(alert.for)) fail(`هشدار ${label}: for باید مانند 5m باشد`);
    if (typeof alert?.threshold !== 'number' || !(alert.threshold > 0)) fail(`هشدار ${label}: threshold عددی مثبت لازم است`);

    if (alert?.source === 'metric') {
      if (!emitted.base.has(alert.metric)) {
        fail(`هشدار ${label}: متریک "${alert.metric}" در observability.ts ثبت نشده است`);
      } else if (!String(alert.expression).includes(alert.metric)) {
        fail(`هشدار ${label}: expression به متریک ${alert.metric} ارجاع نمی‌دهد`);
      }
      if (alert.metric === 'http_request_duration_ms') {
        const budget = /Write/.test(alert.name) ? budgets.writeMs : budgets.readMs;
        if (alert.threshold > budget) fail(`هشدار ${label}: آستانه ${alert.threshold} از بودجهٔ SLO (${budget}ms) شل‌تر است`);
        if (!/http_request_duration_ms_(sum|count|max)/.test(String(alert.expression))) {
          fail(`هشدار ${label}: expression باید sampleهای _sum/_count/_max را به‌کار برد`);
        }
      }
      if (/ErrorRate/.test(alert.name ?? '') && alert.threshold > 0.05) {
        fail(`هشدار ${label}: آستانهٔ نرخ خطا نباید از ۵٪ سند SLO شل‌تر باشد`);
      }
    } else if (alert?.source === 'probe') {
      if (!probes.has(alert.probe)) fail(`هشدار ${label}: probe "${alert.probe}" در مسیرهای API وجود ندارد`);
      else if (!String(alert.expression).includes(alert.probe)) fail(`هشدار ${label}: expression به probe ${alert.probe} ارجاع نمی‌دهد`);
    } else {
      fail(`هشدار ${label}: source باید metric یا probe باشد`);
    }

    const link = String(alert?.runbook ?? '');
    const [path, anchor] = link.split('#');
    if (!path || !existsSync(join(root, path))) fail(`هشدار ${label}: فایل runbook نامعتبر (${link})`);
    if (!anchor || anchor !== String(alert.name).toLowerCase()) fail(`هشدار ${label}: anchor runbook باید #${String(alert.name).toLowerCase()} باشد`);
    if (typeof alert?.name === 'string' && !incident.includes(`### ${alert.name}`)) {
      fail(`هشدار ${label}: بخش ### ${alert.name} در docs/runbooks/incident.md نیست`);
    }
  }

  // ---- dashboard ------------------------------------------------------------
  if (!Array.isArray(dashboard.panels) || dashboard.panels.length === 0) {
    fail('dashboard.json: دستکم یک پنل لازم است');
    dashboard.panels = [];
  }
  if (dashboard.version !== 1) fail('dashboard.json: version باید ۱ باشد');
  const ids = new Set();
  const seen = { healthz: false, readyz: false, latency: false, error5xx: false, rate429: false };
  for (const panel of dashboard.panels) {
    const label = panel?.title ?? `<panel ${panel?.id}>`;
    if (!Number.isInteger(panel?.id) || panel.id <= 0 || ids.has(panel.id)) fail(`پنل ${label}: id یکتا و مثبت لازم است`);
    else ids.add(panel.id);
    if (typeof panel?.title !== 'string' || panel.title.length === 0) fail(`پنل ${label}: عنوان لازم است`);
    if (!Array.isArray(panel?.targets) || panel.targets.length === 0) {
      fail(`پنل ${label}: دستکم یک target لازم است`);
      continue;
    }
    for (const target of panel.targets) {
      if (target.metric !== undefined) {
        if (!emitted.base.has(target.metric)) fail(`پنل ${label}: متریک "${target.metric}" تولید نمی‌شود`);
        if (!String(target.expression).includes(target.metric)) fail(`پنل ${label}: expression به ${target.metric} ارجاع نمی‌دهد`);
        if (target.metric === 'http_request_duration_ms') {
          if (!/http_request_duration_ms_(sum|count|max)/.test(String(target.expression))) {
            fail(`پنل ${label}: expression باید sampleهای _sum/_count/_max را به‌کار برد`);
          }
          seen.latency = true;
        }
        if (/status=~"5\.\."/.test(String(target.expression))) seen.error5xx = true;
        if (/status="429"/.test(String(target.expression))) seen.rate429 = true;
      } else if (target.probe !== undefined) {
        if (!probes.has(target.probe)) fail(`پنل ${label}: probe "${target.probe}" موجود نیست`);
        else if (!String(target.expression).includes(target.probe)) fail(`پنل ${label}: expression به ${target.probe} ارجاع نمی‌دهد`);
        if (target.probe === '/healthz') seen.healthz = true;
        if (target.probe === '/readyz') seen.readyz = true;
      } else {
        fail(`پنل ${label}: target باید metric یا probe داشته باشد`);
      }
    }
  }
  for (const [key, ok] of Object.entries(seen)) {
    if (!ok) fail(`dashboard.json: پوشش پنل برای «${key}» کامل نیست`);
  }
  const linked = new Set(Array.isArray(dashboard.alerts) ? dashboard.alerts : []);
  for (const name of names) if (!linked.has(name)) fail(`dashboard.json: هشدار ${name} در فهرست alerts داشبورد نیست`);
  for (const name of linked) if (!names.has(name)) fail(`dashboard.json: هشدار ناشناخته ${name}`);

  return { ok: errors.length === 0, errors };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = validateObservability(process.argv[2] ?? join(fileURLToPath(new URL('..', import.meta.url))));
  if (!result.ok) {
    console.error('قرارداد مشاهده‌پذیری نقض شد:');
    for (const error of result.errors) console.error(` - ${error}`);
    process.exit(1);
  }
  console.log('قرارداد مشاهده‌پذیری معتبر است (هشدارها، داشبورد، SLO و runbook).');
}
