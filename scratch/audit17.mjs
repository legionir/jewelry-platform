import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
const st = execSync('git status --short', { cwd: root }).toString().split(/\r?\n/).filter(Boolean);
const jb = st.filter(l => l.startsWith('??') && /\.txt$/.test(l.trim()));
console.log('junk count: ' + jb.length);
let del = 0;
for (const l of jb) {
  const f = l.slice(3).trim();
  if (!/\.txt$/.test(f)) continue;
  if (f.includes('..')) continue;
  try { fs.unlinkSync(path.join(root, f)); del++; } catch (e) { console.log('FAIL ' + f + ' ' + e.message); }
}
console.log('deleted: ' + del);
const st2 = execSync('git status --short', { cwd: root }).toString().split(/\r?\n/).filter(Boolean);
console.log('remaining lines: ' + st2.length);
for (const l of st2) console.log(l);
