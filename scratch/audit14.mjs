import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
function sh(cmd) { try { return execSync(cmd, { cwd: root, timeout: 55000 }).toString(); } catch (e) { return 'ERR:' + ((e.stdout || '').toString().slice(0,600) || e.message); } }
fs.writeFileSync('scratch/status-full.txt', sh('git status --short'));
const st = fs.readFileSync('scratch/status-full.txt','utf8');
const lines = st.split(/\r?\n/).filter(Boolean);
console.log('TOTAL status lines: ' + lines.length);
console.log('MODIFIED: ' + lines.filter(l => l.startsWith(' M')).length);
console.log('UNTRACKED: ' + lines.filter(l => l.startsWith('??')).length);
console.log('--- modified files ---');
for (const l of lines.filter(l => !l.startsWith('??'))) console.log(l);
console.log('--- untracked NON-txt (first 60) ---');
let n = 0;
for (const l of lines.filter(l => l.startsWith('??') && !/\.txt$/.test(l))) { console.log(l); if (++n > 60) break; }
console.log('--- HEAD routes/index imports missing contexts? ---');
const ri = sh('git show HEAD:apps/api/src/routes/index.ts');
for (const c of ['production','procurement','financial-accounting','keifi','ops/','platform-admin','import','sales']) console.log(c + ': ' + (ri.includes(c) ? 'IMPORTED-IN-HEAD' : 'not-imported'));
