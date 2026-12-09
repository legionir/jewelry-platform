import fs from 'node:fs';
console.log(fs.readdirSync('apps/api/src/contexts/catalog/presentation').join('\n'));
console.log('---');
console.log(fs.readdirSync('apps/api/src/contexts/catalog').join('\n'));
