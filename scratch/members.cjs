const ts = require('C:\\Users\\Administrator\\Desktop\\p2p\\structured-ai\\structured-temp\\main\\projects\\jewelry-platform\\files\\node_modules\\.pnpm\\typescript@5.9.3\\node_modules\\typescript\\lib\\typescript.js');
const fs = require('node:fs');
const f = process.argv[2];
const src = fs.readFileSync(f, 'utf8');
const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true);
function visit(n) {
  if (ts.isClassDeclaration(n) && n.name) {
    for (const m of n.members) {
      const p1 = sf.getLineAndCharacterOfPosition(m.getStart());
      const p2 = sf.getLineAndCharacterOfPosition(m.getEnd());
      const nm = m.name ? m.name.text : '?';
      console.log('member L' + (p1.line + 1) + '->L' + (p2.line + 1) + ' ' + ts.SyntaxKind[m.kind] + ' ' + nm);
    }
  }
  ts.forEachChild(n, visit);
}
visit(sf);
