#!/usr/bin/env node
/**
 * Design-token gate: raw color literals (hex/rgb/hsl) are allowed ONLY inside
 * packages/design-tokens (the single source of truth). App and component code
 * must consume semantic CSS custom properties such as var(--color-*).
 *
 * Exemptions:
 *  - packages/design-tokens/** (token definitions + palette TS)
 *  - test/spec files (may assert expected contrast/color values)
 *  - meta theme-color in index.html (browser chrome cannot read CSS vars; value
 *    mirrors --color-primary and is checked manually in DESIGN.md)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|\brgba?\s*\(|\bhsla?\s*\(/g;
const EXTENSIONS = new Set(['.scss', '.css', '.html', '.ts']);
const IGNORED_DIRS = new Set(['node_modules', 'dist', '.angular', '.git', 'coverage']);
const THEME_META_RE = /<meta\s+name=["']theme-color["'][^>]*>/g;

export function findColorViolations(text) {
  const violations = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const original = lines[i];
    const line = original.includes('theme-color') ? original.replace(THEME_META_RE, '') : original;
    for (const match of line.matchAll(COLOR_RE)) {
      violations.push({ line: i + 1, value: match[0], snippet: original.trim() });
    }
  }
  return violations;
}

function walk(root, out = []) {
  for (const entry of readdirSync(root)) {
    if (IGNORED_DIRS.has(entry)) continue;
    const full = join(root, entry);
    if (statSync(full).isDirectory()) {
      const segments = full.split(sep);
      if (entry === 'design-tokens' && segments.at(-2) === 'packages') continue;
      walk(full, out);
    } else if (EXTENSIONS.has(entry.slice(entry.lastIndexOf('.')))) {
      if (/\.(test|spec)\.[cm]?[jt]s$/.test(entry)) continue;
      out.push(full);
    }
  }
  return out;
}

function main() {
  const root = process.argv[2] ?? '.';
  let scanned = 0;
  const failures = [];
  for (const dir of ['apps', 'packages']) {
    for (const file of walk(join(root, dir))) {
      scanned += 1;
      const violations = findColorViolations(readFileSync(file, 'utf8'));
      for (const v of violations) {
        failures.push(`${relative(root, file)}:${v.line} raw color "${v.value}" — use a semantic var(--color-*) token (${v.snippet})`);
      }
    }
  }
  if (failures.length > 0) {
    console.error(`Design-token check failed: ${failures.length} raw color literal(s) in ${scanned} files.`);
    for (const failure of failures) console.error(' - ' + failure);
    process.exit(1);
  }
  console.log(`Design-token check passed: ${scanned} files scanned; 0 raw colors outside design-tokens.`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
