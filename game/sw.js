// Keeps the whole game on the device so it works with no internet, and keeps that copy up to date by itself.
// Every time the game opens it plays from the saved copy, then compares that with the website in the background.
// If anything changed, it saves a complete new copy and only then switches to it, so a lost connection can't break the game.
const FILES = ["css/font.css","css/style.css","img/adv-build.webp","img/adv-farm.webp","img/adv-rainbow.webp","img/adv-school.webp","img/adv-sea.webp","img/adv-show.webp","img/adv-smash.webp","img/adv-soccer.webp","img/adv-space.webp","img/adv-story.webp","img/adv-tower.webp","img/adv-train.webp","img/adv-wild.webp","img/adv-world.webp","img/adv.webp","img/build.webp","img/icon-180.png","img/icon-192.png","img/icon-512.png","img/island.webp","img/makeboat.webp","img/makecar.webp","img/maker.webp","img/pilot.webp","img/planes.webp","img/stickers.webp","img/track.webp","img/zone-australia.webp","img/zone-candy.webp","img/zone-canyon.webp","img/zone-cape.webp","img/zone-dinos.webp","img/zone-egypt.webp","img/zone-europe.webp","img/zone-everest.webp","img/zone-ghost.webp","img/zone-home.webp","img/zone-islands.webp","img/zone-japan.webp","img/zone-jungle.webp","img/zone-mars.webp","img/zone-moon.webp","img/zone-newyork.webp","img/zone-northpole.webp","img/zone-orbit.webp","img/zone-pirates.webp","img/zone-reef.webp","img/zone-safari.webp","img/zone-saturn.webp","img/zone-speedway.webp","img/zone-sport.webp","img/zone-toys.webp","img/zone-valley.webp","index.html","js/adventures.js","js/audio.js","js/ball.js","js/beasts.js","js/bridge.js","js/build.js","js/builder.js","js/cast.js","js/clock.js","js/crash.js","js/drive.js","js/duo.js","js/earthdata.js","js/effects.js","js/faces.js","js/farm.js","js/field.js","js/flags.js","js/flight.js","js/garage.js","js/hook.js","js/icons.js","js/input.js","js/island.js","js/jobkit.js","js/jobs.js","js/main.js","js/maker.js","js/me.js","js/missions.js","js/paint.js","js/passport.js","js/photo.js","js/pics.js","js/planebuilder.js","js/planes.js","js/quest.js","js/rail.js","js/save.js","js/school.js","js/sea.js","js/shop.js","js/show.js","js/smash.js","js/soccer.js","js/space.js","js/spots.js","js/stage.js","js/stickers.js","js/story.js","js/story2.js","js/things.js","js/today.js","js/tower.js","js/ui.js","js/util.js","js/vehicles.js","js/walk.js","js/wild.js","js/world/airport.js","js/world/homekit.js","js/world/homelive.js","js/world/hometown.js","js/world/landmarks.js","js/world/party.js","js/world/plan.js","js/world/rails.js","js/world/roadside.js","js/world/routes.js","js/world/scenery.js","js/world/sky.js","js/world/terrain.js","js/world/textures.js","js/world/toykit.js","js/world/track.js","js/world/weather.js","js/world/world.js","js/world/zones.js","js/world/zones2.js","js/world/zones3.js","js/world/zones4.js","js/world/zones5.js","js/world/zones6.js","js/world/zones7.js","js/world/zones8.js","js/world/zones9.js","manifest.webmanifest","vendor/THREE-LICENSE.txt","vendor/three.core.min.js","vendor/three.module.min.js"];
const at = f => new URL(f, self.registration.scope).href, HOME = at('index.html'), DONE = at('__saved');
const key = u => { const n = new URL(u); n.search = n.hash = ''; if (n.pathname.endsWith('/')) n.pathname += 'index.html'; return n.href; };

/* ---------- the saved copy ---------- */
let current = null; // a copy only counts once its DONE mark is written, which happens last
async function saved() { if (current) return current; for (const k of (await caches.keys()).filter(k => k.startsWith('sky2-')).sort().reverse()) { const c = await caches.open(k); if (await c.match(DONE)) { c.id = k; return current = c; } } return null; }
async function tidy() { const c = await saved(); if (c) for (const k of await caches.keys()) if (k.startsWith('sky') && k !== c.id) await caches.delete(k); }

/* ---------- downloading ---------- */
function needs(url, type, text) { // files the game can't start without, so new ones are picked up too
  const L = [], add = m => { if (m && !/^[a-z]+:|^\/\//i.test(m)) L.push(key(new URL(m, url))); };
  if (type === 'js') for (const m of text.matchAll(/(?:^|[;\n}])\s*(?:import|export)\b(?:[^'";]*?\bfrom)?\s*['"](\.[^'"]+)['"]/g)) add(m[1]);
  if (type === 'html') for (const m of text.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+\.(?:js|css))"/g)) add(m[1]);
  return L;
}
async function download(urls) {
  const got = new Map(), must = new Set([HOME]), seen = new Set(), todo = []; const want = u => { if (!seen.has(u) && u.startsWith(self.registration.scope)) { seen.add(u); todo.push(u); } }; [HOME, ...urls].forEach(want);
  const one = async u => {
    const r = await fetch(u, { cache: 'no-cache' }); if (r.status === 404) return; if (!r.ok) throw new Error(r.status + ' ' + u); // 404: that file was removed
    const body = await r.arrayBuffer(), type = /\.js$/.test(u) ? 'js' : /\.html$/.test(u) ? 'html' : ''; got.set(u, { body, type: r.headers.get('content-type') || '' });
    if (type) for (const n of needs(u, type, new TextDecoder().decode(body))) { must.add(n); want(n); }
  };
  while (todo.length) await Promise.all(todo.splice(0, 8).map(one));
  for (const m of must) if (!got.has(m)) throw new Error('missing ' + m); return got; // an unfinished upload: keep the copy that works
}
async function keep(got) { const k = 'sky2-' + String(Date.now()).padStart(15, '0'), c = await caches.open(k); await Promise.all([...got].map(([u, f]) => c.put(u, new Response(f.body, { headers: { 'content-type': f.type } })))); await c.put(DONE, new Response(String(Date.now()))); c.id = k; current = c; }

/* ---------- staying up to date ---------- */
const same = (a, b) => { if (a.byteLength !== b.byteLength) return false; const x = new Uint8Array(a), y = new Uint8Array(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false; return true; };
async function tell() { for (const w of await self.clients.matchAll()) w.postMessage('new version'); }
let busy = null; const update = () => busy = busy || check().catch(() => { }).finally(() => { busy = null; }); // offline or half uploaded: try again next time
async function check() {
  const old = await saved(); if (!old) return; if (Date.now() - Number(await (await old.match(DONE)).text()) < 20000) return; // just saved
  const had = (await old.keys()).map(r => r.url).filter(u => u !== DONE), got = await download([...FILES.map(at), ...had]);
  let changed = had.some(u => !got.has(u)); for (const [u, f] of got) { if (changed) break; const o = await old.match(u); changed = !o || !same(await o.arrayBuffer(), f.body); }
  if (changed) { await keep(got); await tidy(); await tell(); }
}
async function serve(req) {
  const c = await saved(), u = key(req.url), r = c && await c.match(u); if (r) return r;
  const n = await fetch(req); if (c && n.ok && n.type === 'basic' && u.startsWith(self.registration.scope)) c.put(u, n.clone()).catch(() => { }); return n;
}
self.addEventListener('install', e => e.waitUntil(download(FILES.map(at)).then(keep).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(async k => { const older = k.filter(x => x.startsWith('sky')).length > 1; await tidy(); await self.clients.claim(); if (older) await tell(); })));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; e.respondWith(serve(e.request)); if (e.request.mode === 'navigate') e.waitUntil(update()); });
self.addEventListener('message', e => { if (e.data === 'check') e.waitUntil(update()); });
