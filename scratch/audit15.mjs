import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const root = process.cwd();
function sh(cmd) { try { return execSync(cmd, { cwd: root, timeout: 55000 }).toString(); } catch (e) { return 'ERR:' + ((e.stdout || '').toString().slice(0,500) || e.message); } }
function sz(f) { try { return fs.statSync(f).size; } catch (e) { return -1; } }
console.log('ROUTES financial refs (worktree): ' + sh('node -e "const t=require(\'fs\').readFileSync(\'apps/api/src/routes/index.ts\',\'utf8\');console.log((t.match(/financial[^\'\"]*/g)||[]).slice(0,10).join(\'|\'))"').trim());
console.log('--- tests/ ---');
console.log(sh('node -e "const fs=require(\'fs\'),p=require(\'path\');(function w(x,pre){for(const e of fs.readdirSync(x,{withFileTypes:true})){console.log(pre+e.name+(e.isDirectory()?\'/\':\' \'+fs.statSync(p.join(x,e.name)).size));if(e.isDirectory())w(p.join(x,e.name),pre+\'  \');}})(\'apps/api/tests\',\'\')"').slice(0,1500));
console.log('--- scripts/ ---');
console.log(sh('node -e "const fs=require(\'fs\');console.log(fs.readdirSync(\'apps/api/scripts\').join(\'\\n\'))"').slice(0,1000));
console.log('e2e.full.test.ts bytes: ' + sz('apps/api/src/e2e.full.test.ts'));
console.log('gold-ledger-acceptance bytes: ' + sz('apps/api/src/contexts/gold-ledger/gold-ledger-acceptance.test.ts'));
for (const f of ['docs/runbooks/deploy.md','docs/runbooks/incident.md','docs/runbooks/rollback.md']) console.log(f + ' bytes: ' + sz(f));
console.log('--- catalog diff stat ---');
console.log(sh('git diff --stat').slice(0, 800));
console.log('--- junk txt count ---');
console.log(sh('node -e "const {execSync}=require(\'child_process\');const o=execSync(\'git status --short\').toString();const t=o.split(/\\r?\\n/).filter(l=>l.startsWith(\'??\')&&/\\.txt$/.test(l.trim()));console.log(t.length+\' junk txt\');console.log(t.slice(0,70).join(\'\\n\'))"').slice(0,2500));
