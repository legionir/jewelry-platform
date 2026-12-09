import { execSync } from 'node:child_process';
const root = process.cwd();
function sh(cmd) { try { return execSync(cmd, { cwd: root, timeout: 55000 }).toString(); } catch (e) { return 'ERR:' + ((e.stdout || '').toString().slice(0,800) || e.message); } }
console.log('===== ls-files per context (HEAD) =====');
console.log(sh('git ls-files apps/api/src/contexts ^> nul').slice(0, 100) || '(empty check)');
const out = sh('git ls-files apps/api/src/contexts');
const counts = {};
for (const l of out.split(/\r?\n/)) { const m = l.match(/contexts\/([^/]+)\//); if (m) counts[m[1]] = (counts[m[1]] || 0) + 1; }
console.log(JSON.stringify(counts));
console.log('===== HEAD has production? =====');
console.log('production files in HEAD: ' + (counts['production'] || 0));
console.log('===== recent commits touching production =====');
console.log(sh('git log --oneline -5 -- apps/api/src/contexts/production').slice(0, 800));
console.log('===== stash list =====');
console.log(sh('git stash list').slice(0, 500));
console.log('===== newest files in untracked dirs =====');
console.log(sh('node -e "const fs=require(\'fs\'),p=require(\'path\');const r=\'apps/api/src/contexts/production\';let f=[];(function w(x){for(const e of fs.readdirSync(x,{withFileTypes:true})){const fp=p.join(x,e.name);if(e.isDirectory())w(fp);else f.push(fp);}})(r);f=f.map(x=>({x,t:fs.statSync(x).mtime}));f.sort((a,b)=>b.t-a.t);for(const o of f.slice(0,8))console.log(o.t.toISOString()+\' \'+o.x);"').slice(0, 1500));
