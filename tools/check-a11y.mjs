/** Static a11y scan (Angular-aware): img alt, button names, input labels. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.argv[2] ?? '.';
const findings = [];

function walk(dir) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (e === 'node_modules' || e === 'dist') continue;
      walk(p);
      continue;
    }
    if (e.endsWith('.html')) checkHtml(p);
  }
}

function hasAttr(tag, name) {
  return tag.includes(name + '=') || tag.includes('[attr.' + name + ']') || tag.includes('[' + name + ']');
}

function checkHtml(p) {
  const rel = relative(ROOT, p);
  const src = readFileSync(p, 'utf8');
  const imgs = src.match(/<img\b[^>]*>/g) ?? [];
  for (const tag of imgs) {
    if (hasAttr(tag, 'alt') === false) findings.push(rel + ': img without alt: ' + tag.slice(0, 80));
  }
  const labels = src.match(/<label\b[^>]*>[\s\S]*?<\/label>/g) ?? [];
  const labelled = labels.join('\n');
  const buttons = src.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
  for (const tag of buttons) {
    const open = tag.slice(0, tag.indexOf('>') + 1);
    const inner = tag.slice(tag.indexOf('>') + 1, tag.lastIndexOf('<')).replace(/<[^>]*>/g, '').trim();
    if (inner.length > 0) continue;
    if (tag.includes('<ng-content')) continue;
    if (hasAttr(open, 'aria-label') || hasAttr(open, 'aria-labelledby')) continue;
    findings.push(rel + ': button without accessible name: ' + open.slice(0, 80));
  }
  const inputs = src.match(/<(input|select|textarea)\b[^>]*>/g) ?? [];
  for (const tag of inputs) {
    if (hasAttr(tag, 'aria-label') || hasAttr(tag, 'aria-labelledby')) continue;
    if (labelled.includes(tag)) continue;
    const idm = tag.match(/\[attr\.id\]="([^"]+)"|id="([^"]+)"/);
    if (idm && (src.includes('for="' + (idm[1] ?? idm[2]) + '"') || src.includes('[attr.for]="'))) continue;
    findings.push(rel + ': input without label: ' + tag.slice(0, 80));
  }
  if (/<html\b/.test(src) && hasAttr(src.match(/<html\b[^>]*>/)[0], 'lang') === false) {
    findings.push(rel + ': <html> without lang');
  }
}

walk(ROOT);
if (findings.length > 0) {
  console.log('a11y findings (' + findings.length + '):');
  for (const f of findings.slice(0, 60)) console.log(' - ' + f);
  process.exit(1);
}
console.log('a11y static check passed.');
