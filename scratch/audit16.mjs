import { execSync } from 'node:child_process';
import fs from 'node:fs';
const root = process.cwd();
function sh(cmd) { try { return execSync(cmd, { cwd: root, timeout: 55000 }).toString(); } catch (e) { return 'ERR:' + ((e.stdout || '').toString().slice(0,500) || e.message); } }
console.log(sh('git branch backup-20261208-uncommitted-work'));
console.log('backup branch created (empty output = ok)');
for (const f of ['docs/runbooks/deploy.md','docs/runbooks/incident.md','docs/runbooks/rollback.md','apps/api/tests/README.md']) {
  console.log('===== ' + f + ' =====');
  console.log(fs.readFileSync(f, 'utf8').slice(0, 900));
}
console.log('===== phase reports in HEAD? =====');
console.log(sh('git ls-files docs/implementation').slice(0, 1500));
