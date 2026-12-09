const ts = require('C:\\Users\\Administrator\\Desktop\\p2p\\structured-ai\\structured-temp\\main\\projects\\jewelry-platform\\files\\node_modules\\.pnpm\\typescript@5.9.3\\node_modules\\typescript\\lib\\typescript.js');
const fs = require('node:fs');
const f = process.argv[2];
const src = fs.readFileSync(f, 'utf8');
const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true);
function visit(n) {
  if (ts.isClassDeclaration(n) && n.name) {
    const p1 = sf.getLineAndCharacterOfPosition(n.getStart());
    const p2 = sf.getLineAndCharacterOfPosition(n.getEnd());
    console.log('class ' + n.name.text + ' L' + (p1.line + 1) + '->L' + (p2.line + 1) + ' members=' + n.members.length);
  }
  ts.forEachChild(n, visit);
}
visit(sf);
