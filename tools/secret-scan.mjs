#!/usr/bin/env node
/**
 * دروازهٔ اسکن رمز/کلید در فایل‌های track‌شدهٔ git (0.9، QLT-03).
 * فقط الگوهای high-signal را می‌گیرد؛ مقادیر واقعی هرگز چاپ نمی‌شوند.
 *
 *   node tools/secret-scan.mjs [root]      اسکن
 *   node tools/secret-scan.mjs --self-test تأیید خودِ اسکنر
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** الگوهای حساس؛ نام فقط برای گزارش استفاده می‌شود. */
export const SECRET_PATTERNS = [
  { name: 'private-key-pem', re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/ },
  { name: 'aws-access-key-id', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'github-token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,})\b/ },
  { name: 'slack-token', re: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'stripe-live-key', re: /\bsk_live_[0-9a-zA-Z]{20,}\b/ },
  { name: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  {
    name: 'hardcoded-secret-assignment',
    re: /\b[A-Z0-9_]*(?:PASSWORD|SECRET|API_KEY|PRIVATE_KEY|ACCESS_KEY)\s*[:=]\s*['"`][A-Za-z0-9+/_\-]{24,}['"`]/,
  },
];

/** فایل‌هایی که عمداً مقادیر نمونه/آزمایشی دارند (با دلیل). */
export const ALLOWLIST = [
  { match: /^pnpm-lock\.yaml$/, reason: 'integrity hashها، نه رمز' },
  { match: /\.(test|spec)\.[cm]?[jt]sx?$/, reason: 'fixtureهای تست با مقادیر ساختگی' },
  { match: /^\.github\/workflows\/ci\.yml$/, reason: 'secretهای ساختگی CI (فقط برای check:env)' },
  { match: /^tools\/secret-scan\.mjs$/, reason: 'خود اسکنر' },
  { match: /^audit-report\.fa\.md$/, reason: 'گزارش ممیزی که نمونه‌ها را نقل می‌کند' },
  {
    match:
      /^apps\/api\/src\/contexts\/(?:documents\/infrastructure\/file-service|parties\/infrastructure\/local-document-storage)\.ts$/,
    reason: 'DEV_SECRET فقط fallback غیر production؛ در production env الزامی است',
  },
];

function allowed(path) {
  return ALLOWLIST.some((entry) => entry.match.test(path));
}

/** اسکن یک قطعه متن؛ خروجی: نام الگوهای منطبق. */
export function scanText(text) {
  const hits = [];
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.re.test(text)) hits.push(pattern.name);
  }
  return hits;
}

function listFiles(root) {
  try {
    const out = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' });
    return out.split('\0').filter((entry) => entry.length > 0);
  } catch {
    return null;
  }
}

function walk(dir, root, files) {
  for (const name of readdirSyncSafe(dir)) {
    if (name === '.git' || name === 'node_modules' || name === 'dist' || name === '.angular') continue;
    const full = join(dir, name);
    const stats = statSync(full);
    if (stats.isDirectory()) walk(full, root, files);
    else if (stats.isFile()) files.push(full.slice(root.length + 1).replaceAll('\\', '/'));
  }
}

function readdirSyncSafe(dir) {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

export function scanRepository(root) {
  const tracked = listFiles(root);
  const files = tracked ?? [];
  if (tracked === null) walk(root, root, files);
  const findings = [];
  for (const file of files) {
    if (allowed(file)) continue;
    let buffer;
    try {
      buffer = readFileSync(join(root, file));
    } catch {
      continue;
    }
    if (buffer.length > 2_000_000 || buffer.subarray(0, 8192).includes(0)) continue;
    // خطوط دارای نشان `secret-scan-ignore` عمداً از اسکن کنار گذاشته می‌شوند.
    const text = buffer
      .toString('utf8')
      .split('\n')
      .filter((line) => !line.includes('secret-scan-ignore'))
      .join('\n');
    const hits = scanText(text);
    for (const name of hits) findings.push({ file, pattern: name });
  }
  return { scanned: files.length, findings };
}

function selfTest() {
  const fakeAws = ['AKIA', 'ABCDEFGHIJKLMNOP'].join('');
  const fakePem = ['-----BEGIN ', 'RSA PRIVATE KEY-----'].join('');
  const checks = [
    scanText(fakeAws).includes('aws-access-key-id'),
    scanText(fakePem).includes('private-key-pem'),
    scanText('const password = "short";').length === 0,
    scanText('normal prose about rate limits').length === 0,
    scanText(
      ['const DEV_SECRET = "abcdefghijklmnopqrstuvwxyz"; // secret-scan-ignore']
        .filter((line) => !line.includes('secret-scan-ignore'))
        .join('\n'),
    ).length === 0,
  ];
  if (checks.some((ok) => !ok)) {
    console.error('secret-scan self-test FAILED');
    process.exit(1);
  }
  console.log('secret-scan self-test OK (5/5)');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--self-test')) {
    selfTest();
  } else {
    const root = process.argv[2] ?? '.';
    const { scanned, findings } = scanRepository(root);
    if (findings.length > 0) {
      for (const finding of findings) console.error(`SECRET? ${finding.file} → ${finding.pattern}`);
      console.error(`${findings.length} مورد مشکوک در ${scanned} فایل`);
      process.exit(1);
    }
    console.log(`secret scan OK: ${scanned} فایل، ۰ مورد`);
  }
}
