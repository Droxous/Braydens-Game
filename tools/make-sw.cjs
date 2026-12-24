// Optional: refreshes the file list in game/sw.js. The game finds changed files and new code by itself,
// but listing newly added pictures here means they are ready offline before anyone has seen them.
const fs = require('fs'), path = require('path'), G = path.join(__dirname, '../game'), SW = path.join(G, 'sw.js'), L = [];
(function walk(d) { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f !== 'sw.js' && !f.startsWith('.')) L.push(path.relative(G, p).split(path.sep).join('/')); } })(G);
fs.writeFileSync(SW, fs.readFileSync(SW, 'utf8').replace(/^const FILES = .*$/m, () => `const FILES = ${JSON.stringify(L)};`)); console.log(L.length + ' files listed in sw.js');
