import fs from 'node:fs';
const P = 'apps/api/src/routes/index.ts';
let w = fs.readFileSync(P, 'utf8');
const NL = String.fromCharCode(10);
function mustHave(x) { if (!w.includes(x)) throw new Error('missing: ' + x.slice(0, 60)); }
mustHave('    approvals: new InMemoryApprovalRepository(),');
w = w.replace('    approvals: new InMemoryApprovalRepository(),',
  '    approvals: new InMemoryApprovalRepository(),' + NL + '    rolePermissions: new InMemoryRolePermissionRepository(),');
// import repo class: anchor on authorization routes import
const ai = w.indexOf("from '../contexts/authorization/presentation/authorization.routes.js';");
if (ai < 0) throw new Error('auth import anchor missing');
const lineStart = w.lastIndexOf('\n', ai) + 1;
const lineEnd = w.indexOf('\n', ai);
console.log('auth import line: ' + w.slice(lineStart, lineEnd).slice(0, 200));
