#!/usr/bin/env node
/**
 * Context boundary checker for apps/api bounded contexts.
 *
 * Rule: a file inside `apps/api/src/contexts/X/**` may not import from the
 * `infrastructure/` or `presentation/` layer of a *different* context Y.
 * Cross-context imports must go through the public API (`contexts/Y/index.ts`).
 *
 * Usage: node tools/check-context-boundaries.mjs [root]
 * Exit codes: 0 = no violations, 1 = violations found, 2 = runtime error.
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const root = path.resolve(process.argv[2] ?? process.cwd());
const contextsRoot = path.join(root, 'apps', 'api', 'src', 'contexts');
const CONTEXTS = ['identity', 'organizations', 'memberships', 'audit', 'outbox', 'shared'];
const RESTRICTED_LAYERS = ['infrastructure', 'presentation'];
const ignoredDirectories = new Set(['node_modules', 'dist', 'build', 'coverage']);

/** Match a relative import specifier that points into another context's internals. */
const crossContextInternalImport = new RegExp(
  String.raw`(?:\.\.\/)+contexts\/(identity|organizations|memberships|audit|outbox|shared|catalog|billing)\/(infrastructure|presentation)\/`,
);

const violations = [];
let scanned = 0;

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) await walk(absolute);
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith('.ts')) continue;
    scanned += 1;
    const relative = path.relative(contextsRoot, absolute).split(path.sep).join('/');
    const owningContext = relative.split('/')[0];
    const content = await readFile(absolute, 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((line, index) => {
      const match = line.match(crossContextInternalImport);
      if (!match) return;
      const [, targetContext, targetLayer] = match;
      if (targetContext === owningContext) return; // same context: allowed
      violations.push({
        file: `apps/api/src/contexts/${relative}`,
        line: index + 1,
        message: `imports ${targetLayer}/ of context "${targetContext}"; use the public API "contexts/${targetContext}/index.ts" instead`,
      });
    });
  }
}

try {
  await walk(contextsRoot);
} catch (error) {
  process.stderr.write(`Context boundary check failed: ${error.message}\n`);
  process.exit(2);
}

if (violations.length > 0) {
  process.stderr.write(`Context boundary violations (${violations.length}):\n`);
  for (const violation of violations) {
    process.stderr.write(`- ${violation.file}:${violation.line} — ${violation.message}\n`);
  }
  process.exit(1);
}

process.stdout.write(
  `Context boundary check passed: ${scanned} files scanned across ${CONTEXTS.length} contexts; no cross-context infrastructure/presentation imports.\n`,
);
