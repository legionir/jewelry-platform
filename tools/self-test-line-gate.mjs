#!/usr/bin/env node
/**
 * Self-test for tools/check-file-lines.mjs (the 600-line gate).
 *
 * Scenario A: with the over-limit fixture ABSENT, running the gate over the
 *             whole repo must PASS (exit code 0).
 * Scenario B: with the over-limit fixture PRESENT, the gate must FAIL
 *             (non-zero exit code) and report the fixture.
 *
 * The fixture is created and removed by this script, so the repo stays clean.
 *
 * Usage: node tools/self-test-line-gate.mjs
 */
import { spawnSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const MAX_LINES = 600;
const FIXTURE_DIR = path.resolve('tools', '__fixtures__');
const FIXTURE_PATH = path.join(FIXTURE_DIR, 'over-limit.ts');
const GATE_SCRIPT = path.resolve('tools', 'check-file-lines.mjs');
const FIXTURE_LINES = MAX_LINES + 5; // deliberately just over the limit

function runGate() {
  // Simulate the repo-wide gate exactly as `pnpm check:lines` does.
  return spawnSync(process.execPath, [GATE_SCRIPT, '.'], {
    encoding: 'utf8',
    cwd: path.resolve('.'),
  });
}

async function writeFixture() {
  await mkdir(FIXTURE_DIR, { recursive: true });
  const header = [
    '/*',
    ' * SELF-TEST FIXTURE - intentionally over the 600-line gate limit.',
    ' * Created and removed by tools/self-test-line-gate.mjs.',
    ' * NOT product code; must never be committed.',
    ' */',
    '',
    'export const OVER_LIMIT_FIXTURE = true;',
    '',
  ];
  const body = [];
  for (let i = header.length + 1; i <= FIXTURE_LINES; i += 1) {
    body.push(`/* padding line ${String(i).padStart(4, '0')} */`);
  }
  const content = `${[...header, ...body].join('\n')}\n`;
  await writeFile(FIXTURE_PATH, content, 'utf8');
}

async function removeFixture() {
  await rm(FIXTURE_PATH, { force: true });
  await rm(FIXTURE_DIR, { recursive: true, force: true });
}

let failed = false;

try {
  // Scenario A: fixture absent -> gate must pass.
  await removeFixture();
  const pass = runGate();
  const passOk = pass.status === 0;
  console.log(`[A] fixture absent -> expected PASS, exit=${pass.status}: ${passOk ? 'OK' : 'FAIL'}`);
  console.log(`    stdout: ${(pass.stdout ?? '').trim()}`);
  if (!passOk) {
    failed = true;
    console.error(`    stderr: ${(pass.stderr ?? '').trim()}`);
  }

  // Scenario B: fixture present -> gate must fail.
  await writeFixture();
  const fail = runGate();
  const failOk = fail.status !== 0 && (fail.stderr ?? '').includes('over-limit.ts');
  console.log(`[B] fixture present -> expected FAIL, exit=${fail.status}: ${failOk ? 'OK' : 'FAIL'}`);
  console.error(`    stderr: ${(fail.stderr ?? '').trim()}`);
  if (!failOk) failed = true;
} catch (error) {
  failed = true;
  console.error(`self-test error: ${error.message}`);
} finally {
  // Always clean up so the repo stays clean.
  await removeFixture();
}

if (failed) {
  console.error('line-gate self-test: FAILED');
  process.exit(1);
}

console.log('line-gate self-test: PASSED (fixture cleaned up)');
