#!/usr/bin/env node
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

// Locale audit (P13.27): fa-IR centralization + Asia/Tehran single-source-of-truth.
// - The only source literal of Asia/Tehran is packages/formatting/src/date.ts
//   (JIP_TIME_ZONE); docs/tests/auditor itself are allowlisted, everything else fails.
// - No direct toLocaleString use; no Intl with a non-fa-IR literal locale.
// - timeZone literals other than Asia/Tehran fail (except *.test.ts overrides).
// - Every web app must import @jip/formatting and keep an RTL shell (fa/dir).
const root = path.resolve(process.argv[2] ?? process.cwd());
const ignoredDirectories = new Set([
  '.git', 'node_modules', 'dist', 'build', 'coverage', '.angular', '.nx', '.turbo',
  'vendor', 'playwright-report', 'test-results',
]);
const ignoredExtensions = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.zip', '.gz', '.woff', '.woff2', '.ttf', '.otf', '.mp4', '.mp3', '.wav', '.sqlite', '.db']);
const WEB_APPS = ['consumer-web', 'retailer-web', 'wholesaler-web', 'keifi-web', 'manufacturer-web', 'platform-admin-web'];
const TZ = 'Asia/Tehran';
const violations = [];
let scanned = 0;
const appHits = new Map();

function isTestFile(rel) { return rel.endsWith('.test.ts'); }
function isMarkdown(rel) { return rel.endsWith('.md'); }
function isAuditor(rel) { return rel === 'tools/check-locale.mjs'; }
function isTzSource(rel) { return rel === 'packages/formatting/src/date.ts'; }

function checkFile(rel, content) {
  if (content.includes('\0')) return;
  scanned += 1;
  const lines = content.split('\n');
  const appHit = rel.startsWith('apps/') ? WEB_APPS.find((a) => rel.startsWith('apps/' + a + '/')) : undefined;
  if (appHit !== undefined && content.includes('@jip/formatting')) {
    if (!appHits.has(appHit)) appHits.set(appHit, { formatting: true, jalali: false, money: false, weight: false, fineness: false });
    const h = appHits.get(appHit);
    if (/formatDateJalali|formatDate\b|formatDateTime/.test(content)) h.jalali = true;
    if (/formatRial|formatToman|formatMoney/.test(content)) h.money = true;
    if (/formatWeight|formatCarat/.test(content)) h.weight = true;
    if (/formatFineness|formatKarat|finenessFromKarat/.test(content)) h.fineness = true;
  }
  lines.forEach((line, idx) => {
    const at = rel + ':' + (idx + 1);
    if (line.includes(TZ) && !isMarkdown(rel) && !isTzSource(rel) && !isTestFile(rel) && !isAuditor(rel)) {
      violations.push(at + ' hardcoded Asia/Tehran (use JIP_TIME_ZONE from @jip/formatting)');
    }
    if (/\.toLocaleString\s*\(/.test(line)) {
      violations.push(at + ' direct toLocaleString (use @jip/formatting)');
    }
    const intl = line.match(/new Intl\.(DateTimeFormat|NumberFormat|RelativeTimeFormat|Collator|PluralRules|ListFormat)\(\s*["']([^"']+)["']/);
    if (intl !== null && intl[2] !== 'fa-IR') {
      violations.push(at + ' non-fa-IR Intl locale ' + intl[2] + ' (fa-IR is centralized in @jip/formatting)');
    }
    const tz = line.match(/timeZone\s*:\s*["']([^"']+)["']/);
    if (tz !== null && tz[1] !== TZ && !isTestFile(rel)) {
      violations.push(at + ' foreign timeZone ' + tz[1] + ' (display timezone is Asia/Tehran)');
    }
  });
}

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    const rel = path.relative(root, absolute).split(path.sep).join('/');
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) await walk(absolute);
      continue;
    }
    if (!entry.isFile()) continue;
    if (ignoredExtensions.has(path.extname(entry.name).toLowerCase())) continue;
    if (!/\.(ts|tsx|js|mjs|cjs|html|scss|css)$/.test(entry.name)) continue;
    const buffer = await readFile(absolute);
    if (buffer.includes(0)) continue;
    checkFile(rel, buffer.toString('utf8'));
  }
}

try {
  await walk(root);
} catch (error) {
  process.stderr.write('Locale audit failed to scan: ' + error.message + '\n');
  process.exit(2);
}

for (const app of WEB_APPS) {
  const h = appHits.get(app);
  if (h === undefined) violations.push('apps/' + app + ' never imports @jip/formatting');
}

async function readText(rel) {
  try { return (await readFile(path.join(root, rel))).toString('utf8'); }
  catch { return null; }
}
for (const app of WEB_APPS) {
  const index = await readText('apps/' + app + '/src/index.html');
  if (index === null) { violations.push('apps/' + app + ' missing src/index.html'); }
  else {
    if (!index.includes('lang="fa"')) violations.push('apps/' + app + ' index.html missing lang="fa"');
    if (!index.includes('dir="rtl"')) violations.push('apps/' + app + ' index.html missing dir="rtl"');
  }
  const styles = await readText('apps/' + app + '/src/styles.scss');
  if (styles !== null && !/direction\s*:\s*rtl/.test(styles)) violations.push('apps/' + app + ' styles.scss missing direction: rtl');
}

const matrix = WEB_APPS.map((a) => {
  const h = appHits.get(a) ?? { formatting: false, jalali: false, money: false, weight: false, fineness: false };
  return a + ': formatting=' + h.formatting + ' jalali=' + h.jalali + ' money=' + h.money + ' weight=' + h.weight + ' fineness=' + h.fineness;
}).join('\n');

if (violations.length > 0) {
  process.stdout.write('Locale audit FAILED (' + scanned + ' files):\n' + violations.map((v) => ' - ' + v).join('\n') + '\n\nhelper matrix:\n' + matrix + '\n');
  process.exit(1);
}
process.stdout.write('Locale audit passed: ' + scanned + ' files.\n\nhelper matrix:\n' + matrix + '\n');