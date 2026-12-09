import fs from 'node:fs';
const P = 'apps/api/src/routes/mounts.test.ts';
let t = fs.readFileSync(P, 'utf8');
const anchor = 'const printed = app.printRoutes();';
if (!t.includes(anchor)) throw new Error('anchor missing');
t = t.replace(anchor, "const printed = app.printRoutes();\n    console.log('TREE-HEAD:' + printed.slice(0, 600));");
fs.writeFileSync(P, t);
console.log('debug added');
