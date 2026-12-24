#!/usr/bin/env node
/**
 * DS adoption ratchet (item 3.4): page templates must not regress towards raw
 * `<table>` markup. The baseline file is an exact snapshot: migrating a table
 * off the raw list lowers the baseline in the same commit; adding a raw table
 * or leaving a stale baseline entry both fail, so the count can only shrink.
 *
 * Usage: node tools/check-ds-adoption.mjs [root]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export const BASELINE_PATH = 'tools/ds-adoption-baseline.json';

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.ts') || p.endsWith('.html')) out.push(p);
  }
  return out;
}

/** Count raw `<table` occurrences in every page template under apps/<app>/src/app/pages. */
export function scanRawTables(root) {
  const counts = {};
  for (const app of readdirSync(join(root, 'apps'))) {
    const pages = join(root, 'apps', app, 'src', 'app', 'pages');
    if (!existsSync(pages)) continue;
    for (const file of walk(pages)) {
      const n = (readFileSync(file, 'utf8').match(/<table\b/g) ?? []).length;
      if (n > 0) counts[relative(root, file).split('\\').join('/')] = n;
    }
  }
  return counts;
}

export function readBaseline(root) {
  const p = join(root, BASELINE_PATH);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : { rawTables: {} };
}

/** Returns problems: any increase, new raw table, or stale/lowered baseline entry. */
export function checkAgainstBaseline(actual, baselineRawTables) {
  const problems = [];
  for (const [file, n] of Object.entries(actual)) {
    const allowed = baselineRawTables[file];
    if (allowed === undefined) problems.push(`new raw <table> in ${file} (${n}) — migrate to jip-table`);
    else if (n > allowed) problems.push(`raw <table> count increased in ${file}: ${allowed} → ${n}`);
  }
  for (const [file, allowed] of Object.entries(baselineRawTables)) {
    const now = actual[file] ?? 0;
    if (now < allowed) problems.push(`stale baseline for ${file}: baseline ${allowed}, actual ${now} — lower it in ${BASELINE_PATH}`);
  }
  return problems;
}

function main() {
  const root = process.argv[2] ?? '.';
  const actual = scanRawTables(root);
  const baseline = readBaseline(root);
  const problems = checkAgainstBaseline(actual, baseline.rawTables ?? {});
  const remaining = Object.values(actual).reduce((a, b) => a + b, 0);
  if (problems.length > 0) {
    console.error(`DS adoption ratchet failed: ${problems.length} problem(s).`);
    for (const p of problems) console.error(' - ' + p);
    process.exit(1);
  }
  console.log(`DS adoption ratchet passed: ${remaining} raw table(s) remain in ${Object.keys(actual).length} page file(s) (baseline pinned).`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
