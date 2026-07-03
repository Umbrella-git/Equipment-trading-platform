const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, 'attrs-input.html'), 'utf8');
const matches = html.match(/<div class="shuxing">([^<]+)<\/div>/g);
const attrs = [...new Set(matches.map(m => m.replace(/<div class="shuxing">/, '').replace(/<\/div>/, '').trim()))].sort();
fs.writeFileSync(path.join(__dirname, '..', 'src', 'data', 'attributes.json'), JSON.stringify(attrs, null, 2));
console.log(`Saved ${attrs.length} unique attributes`);
