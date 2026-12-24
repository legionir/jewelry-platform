#!/usr/bin/env node
/**
 * DS adoption ratchet (item 3.4): page templates must not regress towards raw
 * `<table>` markup or raw native form controls (`<input>`, `<select>`, `<button>`),
 * and pages must not grow page-level style blocks again. Every list is an exact
 * snapshot: migrating a page off a raw list lowers the baseline in the same
 * commit; adding a raw control/table/style block or leaving a stale baseline
 * entry both fail, so the counts can only shrink.
 *
 * Usage: node tools/check-ds-adoption.mjs [root]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export const BASELINE_PATH = 'tools/ds-adoption-baseline.json';

/** The three legacy lists tracked by the ratchet, mapped to their baseline keys. */
export const RATCHETS = {
  rawTables: 'raw <table>',
  rawFormControls: 'raw form control',
  pageStyleBlocks: 'page style block',
};

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.ts') || p.endsWith('.html')) out.push(p);
  }
  return out;
}

function pageFiles(root) {
  const files = [];
  if (!existsSync(join(root, 'apps'))) return files;
  for (const app of readdirSync(join(root, 'apps'))) {
    const pages = join(root, 'apps', app, 'src', 'app', 'pages');
    if (existsSync(pages)) files.push(...walk(pages));
  }
  return files;
}

function key(root, file) {
  return relative(root, file).split('\\').join('/');
}

/** Count raw `<table` occurrences in every page template under apps/<app>/src/app/pages. */
export function scanRawTables(root) {
  const counts = {};
  for (const file of pageFiles(root)) {
    const n = (readFileSync(file, 'utf8').match(/<table\b/g) ?? []).length;
    if (n > 0) counts[key(root, file)] = n;
  }
  return counts;
}

/** Count raw native form controls (`<input>`, `<select>`, `<button>`) not wrapped by DS components. */
export function scanRawFormControls(root) {
  const counts = {};
  for (const file of pageFiles(root)) {
    const n = (readFileSync(file, 'utf8').match(/<(input|select|button)\b/g) ?? []).length;
    if (n > 0) counts[key(root, file)] = n;
  }
  return counts;
}

/** List pages that still declare a page-level style block (`styles:` or `styleUrl`). */
export function scanPageStyleBlocks(root) {
  const counts = {};
  for (const file of pageFiles(root)) {
    if (!file.endsWith('.ts')) continue;
    const src = readFileSync(file, 'utf8');
    if (/\bstyleUrls?\s*:|\bstyles\s*:/.test(src)) counts[key(root, file)] = 1;
  }
  return counts;
}

export function readBaseline(root) {
  const p = join(root, BASELINE_PATH);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {};
}

/** Returns problems: any increase, new raw entry, or stale/lowered baseline entry. */
export function checkAgainstBaseline(actual, baselineCounts, label = '<table>') {
  const problems = [];
  for (const [file, n] of Object.entries(actual)) {
    const allowed = baselineCounts[file];
    if (allowed === undefined) problems.push(`new raw ${label} in ${file} (${n}) — migrate to DS`);
    else if (n > allowed) problems.push(`raw ${label} count increased in ${file}: ${allowed} → ${n}`);
  }
  for (const [file, allowed] of Object.entries(baselineCounts)) {
    const now = actual[file] ?? 0;
    if (now < allowed) problems.push(`stale baseline for ${file}: baseline ${allowed}, actual ${now} — lower it in ${BASELINE_PATH}`);
  }
  return problems;
}

export function main(root = '.') {
  const baseline = readBaseline(root);
  const scanners = {
    rawTables: scanRawTables,
    rawFormControls: scanRawFormControls,
    pageStyleBlocks: scanPageStyleBlocks,
  };
  const problems = [];
  for (const [name, label] of Object.entries(RATCHETS)) {
    const actual = scanners[name](root);
    const found = checkAgainstBaseline(actual, baseline[name] ?? {}, label);
    for (const p of found) problems.push(`[${name}] ${p}`);
    const remaining = Object.values(actual).reduce((a, b) => a + b, 0);
    if (found.length === 0) {
      console.log(`DS adoption ratchet ${name}: ${remaining} ${label}(s) remain in ${Object.keys(actual).length} page file(s) (baseline pinned).`);
    }
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const problems = main(process.argv[2] ?? '.');
  if (problems.length > 0) {
    console.error(`DS adoption ratchet failed: ${problems.length} problem(s).`);
    for (const p of problems) console.error(' - ' + p);
    process.exit(1);
  }
}
