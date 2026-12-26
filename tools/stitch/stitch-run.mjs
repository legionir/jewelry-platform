#!/usr/bin/env node
/**
 * اجراکنندهٔ صفِّ صفحات Stitch: پرامپت مادر + پرامپت صفحه → خروجی در docs/design/stitch/screens.
 *
 * هیچ کلیدی در این فایل نیست؛ کلید از STITCH_API_KEY یا فایل کانفیگ (git-ignored) خوانده می‌شود.
 * نام/ورودی ابزار Stitch فرض نمی‌شود: اول `--discover` ابزارها را فهرست می‌کند، بعد با `--tool`
 * و `--arg-map` نگاشت پرامپت روی آرگومان‌ها را می‌دهید.
 *
 *   node tools/stitch/stitch-run.mjs --discover
 *   node tools/stitch/stitch-run.mjs --list
 *   node tools/stitch/stitch-run.mjs --dry-run --app consumer-web --page login
 *   node tools/stitch/stitch-run.mjs --tool <generateTool> --arg-map prompt=prompt --app consumer-web --page login
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMcpClient } from './mcp-http.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const packDir = join(root, 'docs', 'design', 'stitch');
const outDir = join(packDir, 'screens');
const configFile = join(root, '.stitchrc.json');

function fail(msg, code = 1) { console.error(`✗ ${msg}`); process.exit(code); }

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) { out[key] = next; i += 1; } else out[key] = true;
    } else out._.push(a);
  }
  return out;
}

/** کلاینت: URL و هدر از env/کانفیگ؛ هرگز مقدار کلید لاگ نمی‌شود. */
function buildClient(args) {
  let cfg = {};
  if (existsSync(configFile)) {
    try { cfg = JSON.parse(readFileSync(configFile, 'utf8')); } catch (e) { fail(`invalid ${relative(root, configFile)}: ${e.message}`); }
  }
  const url = args.url || process.env.STITCH_MCP_URL || cfg.url || 'https://stitch.googleapis.com/mcp';
  const apiKey = process.env.STITCH_API_KEY || cfg.apiKey;
  if (!apiKey) fail(`no API key. set STITCH_API_KEY or put "apiKey" in ${relative(root, configFile)} (git-ignored).`, 2);
  const headerName = args['header-name'] || process.env.STITCH_API_KEY_HEADER || cfg.apiKeyHeader || 'X-Goog-Api-Key';
  const headers = { [headerName]: apiKey, ...(cfg.headers || {}) };
  return createMcpClient({ url, headers, timeoutMs: Number(args.timeout || cfg.timeoutMs || 180000) });
}

/** پرامپت مادر: متن داخل اولین بلوک fenced ```text در 00-master-style.md. */
function readMaster() {
  const file = join(packDir, '00-master-style.md');
  if (!existsSync(file)) fail(`master style not found: ${relative(root, file)}`);
  const src = readFileSync(file, 'utf8');
  const m = src.match(/```text\r?\n([\s\S]*?)\r?\n```/);
  if (!m) fail('master style has no ```text block');
  return m[1].trim();
}

/** پرامپت‌های صفحه: هر بخش `## N. slug — …` دقیقاً یک بلوک ```text دارد. */
function readPages(app) {
  const file = join(packDir, 'prompts', `${app}.md`);
  if (!existsSync(file)) fail(`prompt file not found: ${relative(root, file)}`);
  const src = readFileSync(file, 'utf8');
  const re = /^## (\d+)\.\s+([a-z0-9-]+)[^\n]*\n([\s\S]*?)(?=^## \d+\.|\s*$)/gm;
  const pages = [];
  let m;
  while ((m = re.exec(src))) {
    const body = m[3];
    const block = body.match(/```text\r?\n([\s\S]*?)\r?\n```/);
    if (!block) fail(`page "${m[2]}" in ${app}.md has no ```text block`);
    const img = body.match(/ui-screenshots\/([a-z-]+)\/desktop\/([a-z0-9-]+)\.png/);
    pages.push({ app, slug: m[2], title: m[0].split('\n')[0].replace(/^## \d+\.\s+/, '').trim(), prompt: block[1].trim(), screenshot: img ? join(root, 'docs', 'audit', 'ui-screenshots', img[1], 'desktop', `${img[2]}.png`) : null });
  }
  if (!pages.length) fail(`no page sections parsed from ${app}.md`);
  return pages;
}

function listApps() {
  const dir = join(packDir, 'prompts');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, '')).sort();
}

/** نگاشت "prompt=prompt,image=image" → آرگومان‌های ابزار. */
function buildArgs(argMap, pagePrompt, fullPrompt, page) {
  const map = String(argMap || 'prompt=prompt').split(',').map((kv) => kv.trim()).filter(Boolean).map((kv) => { const [k, v] = kv.split('='); return [k.trim(), (v || k).trim()]; });
  const sources = { prompt: fullPrompt, masterPrompt: readMaster(), pagePrompt, title: page.title, slug: page.slug, app: page.app, screenshot: page.screenshot || '' };
  const out = {};
  for (const [srcKey, argName] of map) {
    if (!(srcKey in sources)) fail(`unknown arg-map source "${srcKey}". valid: ${Object.keys(sources).join(', ')}`);
    out[argName] = sources[srcKey];
  }
  return out;
}

/** استخراج HTML از پاسخ متنی: بلوک fenced یا کل متن اگر با <!doctype/<html شروع شود. */
export function extractHtml(text) {
  if (!text) return null;
  const fenced = text.match(/```(?:html)?\r?\n([\s\S]*?)\r?\n```/i);
  const candidate = (fenced ? fenced[1] : text).trim();
  if (/^<!doctype html|^<html/i.test(candidate)) return candidate;
  return null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args['list']) {
    for (const app of listApps()) { const pages = readPages(app); console.log(`\n${app} (${pages.length})`); for (const p of pages) console.log(`  ${p.slug.padEnd(24)} ${p.title}`); }
    return;
  }
  if (args.discover) {
    const client = buildClient(args);
    const info = await client.init().catch((e) => fail(`initialize failed: ${e.message}${e.status ? ` (HTTP ${e.status})` : ''}`));
    console.log(`✓ connected  server="${info?.serverInfo?.name || '?'}" version=${info?.serverInfo?.version || '?'} protocol=${client.protocol}`);
    const tools = await client.listTools().catch((e) => fail(`tools/list failed: ${e.message}`));
    console.log(`tools (${tools.length}):`);
    for (const t of tools) console.log(`  - ${t.name}${t.description ? ` — ${t.description.split('\n')[0]}` : ''}`);
    await client.close();
    return;
  }
  const app = args.app;
  const only = args.page;
  if (!app) fail('usage: --list | --discover | --app <app> [--page <slug>] [--dry-run | --tool <name> --arg-map k=v]', 2);
  const master = readMaster();
  const pages = readPages(app).filter((p) => !only || p.slug === only);
  if (!pages.length) fail(`page "${only}" not found in ${app}.md`);
  if (args['dry-run']) {
    for (const page of pages) {
      const full = `${master}\n\n=== PAGE BRIEF: ${page.app} / ${page.slug} ===\n${page.prompt}`;
      console.log(`\n${'='.repeat(72)}\n${page.app} / ${page.slug}  →  ${relative(root, join(outDir, page.app, `${page.slug}.html`))}\n${'-'.repeat(72)}\n${full}`);
    }
    return;
  }
  if (!args.tool) fail('pass --tool <generateToolName> (find it with --discover), or use --dry-run', 2);
  const client = buildClient(args);
  await client.init().catch((e) => fail(`initialize failed: ${e.message}`));
  let ok = 0;
  for (const page of pages) {
    const full = `${master}\n\n=== PAGE BRIEF: ${page.app} / ${page.slug} ===\n${page.prompt}`;
    const toolArgs = buildArgs(args['arg-map'], page.prompt, full, page);
    const outFile = join(outDir, page.app, `${page.slug}.html`);
    console.log(`→ ${page.app}/${page.slug} …`);
    const res = await client.callTool(args.tool, toolArgs).catch((e) => { console.error(`  ✗ ${e.message}`); return null; });
    if (!res) continue;
    if (res.isError) { console.error(`  ✗ tool error: ${(res.text || '').slice(0, 300)}`); continue; }
    const html = extractHtml(res.text);
    if (!html) { console.error(`  ✗ no HTML in response (first 200 chars): ${(res.text || '').replace(/\s+/g, ' ').slice(0, 200)}`); continue; }
    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, `${html}\n`, 'utf8');
    console.log(`  ✓ saved ${relative(root, outFile)} (${html.length.toLocaleString('en')} B)`);
    ok += 1;
  }
  await client.close();
  console.log(`\ndone: ${ok}/${pages.length} saved`);
  if (ok < pages.length) process.exitCode = 1;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
