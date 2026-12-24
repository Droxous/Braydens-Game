// Writes game/sw.js, which lets the web game work with no internet. Run after changing anything in game/.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), G = path.join(__dirname, '../game'), L = [];
(function walk(d) { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f !== 'sw.js' && !f.startsWith('.')) L.push(path.relative(G, p).split(path.sep).join('/')); } })(G);
const h = crypto.createHash('sha1'); for (const f of L) h.update(f).update(fs.readFileSync(path.join(G, f)));
fs.writeFileSync(path.join(G, 'sw.js'), `// Made by tools/make-sw.cjs: keeps the whole game on the device so it works offline.
const V = 'sky-${h.digest('hex').slice(0, 10)}', FILES = ${JSON.stringify(['./', ...L])};
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('sky-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
`); console.log(L.length + ' files listed in sw.js');
