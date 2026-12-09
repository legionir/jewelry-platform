import { execSync } from 'node:child_process';
const root = process.cwd();
function sh(cmd) { try { return execSync(cmd, { cwd: root, timeout: 55000 }).toString(); } catch (e) { return 'ERR:' + ((e.stdout || '').toString().slice(0,600) || e.message); } }
console.log(sh('git log --oneline -25').slice(0, 2000));
console.log('--- 0df4304 exists? ---');
console.log(sh('git show --stat --oneline 0df4304').slice(0, 1200));
console.log('--- any commit ever touched production? ---');
console.log(sh('git log --all --oneline -- apps/api/src/contexts/production').slice(0, 800));
console.log('--- branch -a ---');
console.log(sh('git branch -a').slice(0, 600));
