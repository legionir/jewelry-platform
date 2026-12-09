import { execSync } from 'node:child_process';
const root = process.cwd();
function sh(cmd) { try { return execSync(cmd, { cwd: root, timeout: 55000 }).toString(); } catch (e) { return 'ERR ' + cmd + ' :: ' + (e.stdout ? e.stdout.toString().slice(0,1500) : e.message); } }
console.log('===== GIT STATUS =====');
console.log(sh('git status --short').slice(0, 3000));
console.log('===== TODO/FIXME in apps+packages (non-test) =====');
console.log(sh('grep -rn --include=*.ts -i -E \'TODO|FIXME|HACK|XXX\' apps/api/src packages/database/src packages/formatting/src apps/*/src 2>/dev/null | grep -v test | head -30').slice(0, 3000));
console.log('===== commission-like fields in trade/sales/keifi =====');
console.log(sh('grep -rni --include=*.ts -E \'commission|\bfee\b|royalty\' apps/api/src/contexts/keifi apps/api/src/contexts/sales apps/api/src/contexts/procurement apps/api/src/contexts/billing 2>/dev/null | grep -vi test | head -20').slice(0, 2500));
