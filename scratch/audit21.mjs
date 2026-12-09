import fs from 'node:fs';
const t = fs.readFileSync('jewelry-platform-spec/DATA_MODEL.md', 'utf8');
const lines = t.split(/\r?\n/);
function section(h) {
  const i = lines.findIndex(l => l.trim() === h);
  if (i < 0) return h + ' NOT FOUND';
  let j = i + 1;
  while (j < lines.length && !/^## /.test(lines[j])) j++;
  return lines.slice(i, j).join('\n').slice(0, 2200);
}
for (const h of ['## 5. Context: Network', '## 6. Context: Catalog', '## 7. Context: Pricing', '## 2. Context: Identity', '## 3. Context: Organizations & Authorization']) {
  console.log('############ ' + h);
  console.log(section(h));
  console.log('');
}
