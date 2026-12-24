#!/usr/bin/env node
/**
 * دروازهٔ ممیزی وابستگی‌ها (0.9، QLT-03).
 * هر advisory با شدت high/critical که در baseline نباشد → خروجی غیرصفر.
 * خطای شبکه/خروجی نامعتبر pnpm audit هم fail-closed است.
 *
 *   node tools/audit-gate.mjs            اجرا روی مخزن جاری
 *   node tools/audit-gate.mjs --self-test
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const BLOCKING = new Set(['high', 'critical']);

/** ارزیابی گزارش pnpm audit در برابر شناسه‌های baseline. */
export function evaluateAudit(report, baselineIds) {
  const advisories = report?.advisories ?? {};
  const blocking = [];
  const known = [];
  for (const advisory of Object.values(advisories)) {
    if (!BLOCKING.has(advisory.severity)) continue;
    const entry = {
      id: advisory.github_advisory_id,
      module: advisory.module_name,
      severity: advisory.severity,
      title: advisory.title,
    };
    if (baselineIds.has(entry.id)) known.push(entry);
    else blocking.push(entry);
  }
  return { blocking, known };
}

function selfTest() {
  const report = {
    advisories: {
      a: { github_advisory_id: 'GHSA-known', severity: 'critical', module_name: 'x', title: 't' },
      b: { github_advisory_id: 'GHSA-new', severity: 'high', module_name: 'y', title: 't' },
      c: { github_advisory_id: 'GHSA-low', severity: 'moderate', module_name: 'z', title: 't' },
    },
  };
  const { blocking, known } = evaluateAudit(report, new Set(['GHSA-known']));
  const ok =
    blocking.length === 1 &&
    blocking[0].id === 'GHSA-new' &&
    known.length === 1 &&
    known[0].id === 'GHSA-known';
  if (!ok) {
    console.error('audit-gate self-test FAILED');
    process.exit(1);
  }
  console.log('audit-gate self-test OK (3/3)');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--self-test')) {
    selfTest();
    process.exit(0);
  }
  const baseline = JSON.parse(readFileSync(join(ROOT, '.github/audit-baseline.json'), 'utf8'));
  const baselineIds = new Set(Object.keys(baseline.advisories ?? {}));
  const result = spawnSync('pnpm', ['audit', '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    shell: process.platform === 'win32',
  });
  let report;
  try {
    report = JSON.parse(result.stdout);
  } catch {
    console.error('pnpm audit خروجی JSON معتبر نداد (fail-closed).');
    console.error((result.stderr || result.stdout || '').slice(0, 2000));
    process.exit(1);
  }
  const { blocking, known } = evaluateAudit(report, baselineIds);
  console.log(`audit gate: ${known.length} مورد high/critical در baseline، ${blocking.length} مورد جدید`);
  if (blocking.length > 0) {
    for (const item of blocking) {
      console.error(`NEW ${item.severity.toUpperCase()} ${item.id} (${item.module}) — ${item.title}`);
    }
    console.error('یا رفع/ارتقا کنید یا دلیل پذیرش را در .github/audit-baseline.json ثبت کنید.');
    process.exit(1);
  }
}
