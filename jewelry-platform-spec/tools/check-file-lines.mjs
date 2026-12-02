#!/usr/bin/env node
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const MAX_LINES = 600;
const root = path.resolve(process.argv[2] ?? process.cwd());
const ignoredDirectories = new Set([
  '.git', 'node_modules', 'dist', 'build', 'coverage', '.angular', '.nx',
  '.turbo', 'vendor', 'playwright-report', 'test-results',
]);
const ignoredFiles = new Set([
  'pnpm-lock.yaml', 'package-lock.json', 'yarn.lock', 'bun.lockb',
]);
const ignoredExtensions = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.zip', '.gz',
  '.woff', '.woff2', '.ttf', '.otf', '.mp4', '.mp3', '.wav', '.sqlite', '.db',
]);
const violations = [];
let scanned = 0;

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    const relative = path.relative(root, absolute).split(path.sep).join('/');

    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) await walk(absolute);
      continue;
    }

    if (!entry.isFile() || ignoredFiles.has(entry.name)) continue;
    if (ignoredExtensions.has(path.extname(entry.name).toLowerCase())) continue;

    const buffer = await readFile(absolute);
    if (buffer.includes(0)) continue;

    const content = buffer.toString('utf8');
    const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = normalized.length === 0
      ? 0
      : normalized.endsWith('\n')
        ? normalized.slice(0, -1).split('\n').length
        : normalized.split('\n').length;

    scanned += 1;
    if (lines > MAX_LINES) violations.push({ file: relative, lines });
  }
}

try {
  await walk(root);
} catch (error) {
  process.stderr.write(`Line check failed: ${error.message}\n`);
  process.exit(2);
}

if (violations.length > 0) {
  process.stderr.write(`File line limit exceeded (${MAX_LINES} lines):\n`);
  for (const item of violations) {
    process.stderr.write(`- ${item.file}: ${item.lines} lines\n`);
  }
  process.exit(1);
}

process.stdout.write(`File line check passed: ${scanned} files scanned; maximum ${MAX_LINES} lines.\n`);
