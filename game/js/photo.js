// The camera: stop time, look around, zoom in and take a picture. Animals and places are recognised, and the best picture of each one goes into the album.
import { THREE, clamp, lerp, damp, wrapAngle } from './util.js';
import { sfx, say } from './audio.js';
import { icon } from './icons.js';
import { save, store } from './save.js';
import { input, readInput } from './input.js';
import { zoneById, ZONES } from './world/zones.js';
const $ = s => document.querySelector(s), V = new THREE.Vector3(), V2 = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
const stars = n => [1, 2, 3].map(i => `<i class="${i <= n ? 'y' : ''}">${icon('star')}</i>`).join('');

/* ---------- where the pictures are kept: on this device ---------- */
const mem = new Map(); let base = null;
const open = () => base || (base = new Promise(ok => { try { const r = indexedDB.open('sky-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'k' }); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null); } catch { ok(null); } }));
const ask = async (mode, fn) => { const d = await open(); if (!d) return null; return new Promise(ok => { try { const t = d.transaction('p', mode), r = fn(t.objectStore('p')); t.oncomplete = () => ok(r?.result ?? null); t.onerror = t.onabort = () => ok(null); } catch { ok(null); } }); };
export const shelf = {
  async all() { const L = await ask('readonly', s => s.getAll()); for (const o of L || []) if (!mem.has(o.k)) mem.set(o.k, o); return [...mem.values()].sort((a, b) => b.t - a.t); },
  put(o) { mem.set(o.k, o); return ask('readwrite', s => s.put(o)); },
  del(k) { mem.delete(k); return ask('readwrite', s => s.delete(k)); }, clear() { mem.clear(); return ask('readwrite', s => s.clear()); }
};
// which animals live where (the album shows an empty frame for each one that is still missing)
export const BEASTS = [["", "My Puppy"], ["safari", "Elephant"], ["safari", "Giraffe"], ["safari", "Zebra"], ["safari", "Lion"], ["safari", "Flamingo"], ["australia", "Kangaroo"], ["northpole", "Polar Bear"], ["northpole", "Penguin"], ["europe", "Cow"], ["egypt", "Camel"], ["canyon", "Eagle"], ["newyork", "Seagull"], ["pirates", "Red Parrot"], ["pirates", "Yellow Parrot"], ["islands", "Whale"], ["cape", "Alligator"], ["dinos", "T. Rex"], ["dinos", "Long Neck Dinosaur"], ["dinos", "Triceratops"], ["reef", "Dolphin"], ["reef", "Shark"], ["reef", "Sea Turtle"], ["reef", "Manta Ray"], ["reef", "Octopus"], ["reef", "Jellyfish"], ["reef", "Crab"], ["reef", "Clownfish"], ["reef", "Lantern Fish"], ["orbit", "Astronaut"], ["mars", "Martian"]];

/* ---------- the camera ---------- */
export class Camera {
  constructor(c) {
    this.c = c; this.on = false; this.last = null; const d = $('#ph-drag'), pts = new Map(); let gap = 0;
    d.addEventListener('pointerdown', e => { if (this.card) return; pts.set(e.pointerId, [e.clientX, e.clientY]); try { d.setPointerCapture(e.pointerId); } catch { } gap = 0; });
    d.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p || this.card) return; if (pts.size === 1) { const k = this.fov / 60 * 2.1 / innerHeight; this.move((e.clientX - p[0]) * k, (e.clientY - p[1]) * k); } p[0] = e.clientX; p[1] = e.clientY; if (pts.size === 2) { const [a, b] = [...pts.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.zoom(gap / g); gap = g; } });
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) d.addEventListener(k, e => { pts.delete(e.pointerId); gap = 0; }); d.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY > 0 ? 1.1 : .91); }, { passive: false });
    const tap = (s, fn) => $(s).addEventListener('click', fn); tap('#ph-x', () => this.exit()); tap('#ph-go', () => this.shoot()); tap('#ph-self', () => { sfx.tap(); this.selfie(!this.self); }); tap('#ph-in', () => { sfx.tap(); this.zoom(.72); }); tap('#ph-out', () => { sfx.tap(); this.zoom(1.38); }); tap('#po-ok', () => this.exit()); tap('#po-more', () => { sfx.tap(); this.hideCard(); });
  }
  move(dx, dy) { this.yaw = wrapAngle(this.yaw + dx); this.pit = clamp(this.pit + dy * (this.self ? -1 : 1), this.self ? -.5 : -1.35, 1.3); this.aim = null; }
  zoom(k) { this.want = clamp(this.want * k, 9, 72); this.aim = null; }
  // things worth a picture: [name, kind, position, size, fact]
  subjects() {
    const w = this.c.world, L = this.L || (this.L = []); L.length = 0; const add = (k, name, x, y, z, r, fact, kind) => L.push({ k, name, x, y, z, r, fact, kind }); const names = [];
    for (const o of w.life) { names.push(o.name.toLowerCase()); const k = (o.big ? 's:' + w.zone.id + ':' : 'a:') + o.name; if (o.all) for (const p of o.all()) add(k, o.name, p.x, p.y + (o.up || 0), p.z, o.r * (p.k || 1), o.fact, 'a'); else { const p = o.p(); if (p) add(k, o.name, p.x, p.y + (o.up || 0), p.z, o.r, o.fact, o.big ? 's' : 'a'); } }
    for (const s of w.spots) { const n = s.name.toLowerCase(); if (!names.some(a => n.includes(a))) add('s:' + s.id, s.name, s.x, s.y, s.z, Math.min(s.r * .42, 170), s.fact, 's'); }
    const st = this.c.stroll; if (st) { const d = st.dog.position; add('a:My Puppy', 'My Puppy', d.x, d.y + 2.4, d.z, 3.4, 'Good dog! A puppy sleeps up to 18 hours a day.', 'a'); for (const q of st.folk) { const p = q.m.position; add('m:friend', 'A new friend', p.x, p.y + 4, p.z, 4.6, 'Smile! You have a new friend.', 'm'); } } return L;
  }
  enter() {
    const c = this.c, f = c.flight, cam = c.cam; this.on = true; this.self = false; this.fov = cam.fov; this.want = 50; this.card = false; this.f = null; $('#pola').classList.remove('on'); E.setFromQuaternion(cam.quaternion, 'YXZ'); this.yaw = E.y; this.pit = clamp(E.x, -.7, .7); this.dt = 0; this.tT = 0; this.place(1); sfx.camera(); const walk = !!f.walk; $('#ph-self span').textContent = 'Selfie'; c.player.group.visible = false; if (!save.seen.photo) { say('Drag to look around. Then press the big button!', true); $('#ph-tip').classList.add('on'); }
    // point at the nicest thing nearby
    let b = null, s = 0; for (const o of this.subjects()) { const d = V.set(o.x, o.y, o.z).sub(cam.position).length(), a = Math.abs(wrapAngle(Math.atan2(-V.x, -V.z) - this.yaw)), k = o.r / Math.max(d, o.r) * (a < 1 ? 1 : .12) * (o.kind === 'a' ? 1.7 : o.kind === 'm' ? .3 : 1) * (save.photos[o.k] ? .5 : 1); if (d < 2600 && k > s && !this.hidden(o)) { s = k; b = o; } } if (b && s > .035) this.aim = b; void walk;
  }
  selfie(on) { const c = this.c, f = c.flight; this.self = on; c.player.group.visible = on; $('#ph-self span').textContent = on ? 'Turn around' : 'Selfie'; const o = this.see; if (on) { if (o) this.yaw = Math.atan2(-(o.x - f.pos.x), -(o.z - f.pos.z)); else this.yaw = wrapAngle(f.h + (f.walk ? Math.PI : .7)); this.pit = .16; this.want = 52; if (f.walk) { f.h = wrapAngle(this.yaw + Math.PI); f.waveT = 1; } } else { this.pit = 0; this.want = 50; } this.aim = null; this.place(1); }
  place(k) {
    const c = this.c, f = c.flight, cam = c.cam, w = c.world; Q.setFromEuler(E.set(this.pit * (this.self ? -1 : 1), this.yaw, 0, 'YXZ')); cam.up.set(0, 1, 0);
    if (this.self) { const D = f.walk ? 15 : c.player.size * 1.5 + 9; P.copy(f.pos); P.y += f.walk ? 4.6 : c.player.size * .06; V.set(0, 0, 1).applyQuaternion(Q); cam.position.copy(P).addScaledVector(V, D); const g = w.ground(cam.position.x, cam.position.z) + 1.5; if (cam.position.y < g) cam.position.y = g; } else { cam.position.copy(f.pos); cam.position.y += f.walk ? 5.2 : c.player.size * .18 + 1; } cam.quaternion.copy(Q); this.fov = k === 1 ? this.want : damp(this.fov, this.want, 8, k); const asp = cam.aspect; cam.fov = asp < 1 ? Math.min(100, this.fov * 1.25) : this.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  hidden(o) { const c = this.c, w = c.world, a = c.cam.position, n = 14; if (w.zone.void) return false; const d = V.set(o.x, o.y + o.r * .3, o.z).distanceTo(a); for (let i = 1; i < n; i++) { const u = i / n * (1 - Math.min(.6, o.r / d)); V2.lerpVectors(a, V, u); if (V2.y < w.h(V2.x, V2.z) - 2) return true; if (d < 1500 && w.hit(V2, .5) && Math.hypot(V2.x - o.x, V2.z - o.z) > o.r * 1.6) return true; } return false; }
  // the best subject in the frame, and how good the picture is
  judge() {
    const cam = this.c.cam, t = Math.tan(cam.fov * Math.PI / 360), fr = this.frame(); let best = null, bs = 0; for (const o of this.subjects()) { V.set(o.x, o.y, o.z); const d = V.distanceTo(cam.position); if (d > 9000) continue; V.applyMatrix4(cam.matrixWorldInverse); if (V.z > -1) continue; const x = V.x / (-V.z * t * cam.aspect), y = V.y / (-V.z * t), sz = o.r / (-V.z * t) / (fr.h / innerHeight), cx = x * innerWidth / fr.w, cy = y * innerHeight / fr.h, off = Math.max(0, Math.hypot(cx, cy) - sz * .35); if (Math.abs(cx) > 1 || Math.abs(cy) > 1 || sz < .035) continue; const n = sz > .24 && sz < 1.7 && off < .42 ? 3 : sz > .11 && off < .72 ? 2 : 1, s = n * 10 + Math.min(sz, 1) * 9 - off * 4 + (o.kind === 'a' ? 6 : o.kind === 'm' ? -8 : 0); if (s > bs && !this.hidden(o)) { bs = s; best = Object.assign(o, { n, sz, sx: (x + 1) / 2, sy: (1 - y) / 2, px: Math.min(sz, 1.05) * fr.h }); } } return best;
  }
  frame() { const W = innerWidth, H = innerHeight, h = Math.min(H * .74, W * .9 * .75), w = h * 4 / 3; return { x: (W - w) / 2, y: (H - h) / 2 - H * .02, w, h }; }
  update(dt) {
    const c = this.c; if (this.card) { this.dt = 0; return this.place(.0001); } const I = readInput(dt, false); if (Math.abs(I.x) + Math.abs(I.y) > .08) { this.yaw = wrapAngle(this.yaw - I.x * dt * this.fov / 34); this.pit = clamp(this.pit + I.y * dt * this.fov / 40 * (this.self ? -1 : 1), -1.3, 1.3); this.aim = null; } if (I.boost && input.kind !== 'touch') this.zoom(1 - dt * 1.2); if (I.slow) this.zoom(1 + dt * 1.2);
    if (this.aim) { const o = this.aim; V.set(o.x, o.y, o.z).sub(c.cam.position); const a = wrapAngle(Math.atan2(-V.x, -V.z) - this.yaw), b = Math.atan2(V.y, Math.hypot(V.x, V.z)) - this.pit, k = 1 - Math.exp(-4 * dt); this.yaw += a * k; this.pit += b * k; this.want = damp(this.want, clamp(Math.atan(o.r / V.length()) * 2 * 57.3 * 1.9, 14, 55), 3, dt); if (Math.abs(a) + Math.abs(b) < .01 && (this.tT += dt) > .8) this.aim = null; }
    this.place(dt); if (this.self && c.flight.walk) c.flight.pose(c.player, dt); if ((this.jT = (this.jT || 0) - dt) < 0) { this.jT = .1; this.see = this.judge(); this.label(); }
  }
  label() {
    const o = this.see, t = $('#ph-tag'), b = $('#ph-box'), k = o ? o.k + o.n : ''; const f = this.frame(), F = $('#ph-frame').style; F.left = f.x + 'px'; F.top = f.y + 'px'; F.width = f.w + 'px'; F.height = f.h + 'px'; b.classList.toggle('on', !!o); if (o) { const s = clamp(o.px, 34, f.h * .96); b.style.width = b.style.height = s + 'px'; b.style.left = o.sx * innerWidth - f.x - s / 2 + 'px'; b.style.top = o.sy * innerHeight - f.y - s / 2 + 'px'; } if (k === this.lk) return; this.lk = k; t.classList.toggle('on', !!o); $('#ph-frame').classList.toggle('good', o?.n === 3); if (o) { t.querySelector('span').textContent = o.name; t.querySelector('b').innerHTML = stars(o.n); if (o.n === 3) sfx.tap(); }
  }
  async shoot() {
    if (this.card || !this.on) return; const c = this.c, o = this.judge(), f = this.frame(), R = c.R, el = R.domElement, W = 720, H = 540; if (this.self && c.flight.walk) c.flight.pose(c.player, .001); R.render(c.scene, c.cam); const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const kx = el.width / innerWidth, ky = el.height / innerHeight; cv.getContext('2d').drawImage(el, f.x * kx, f.y * ky, f.w * kx, f.h * ky, 0, 0, W, H); let url = cv.toDataURL('image/webp', .84); if (!url.startsWith('data:image/webp')) url = cv.toDataURL('image/jpeg', .84);
    this.card = true; sfx.camera(); c.ui.flash(true); setTimeout(() => c.ui.flash(false), 110); $('#ph-tip').classList.remove('on'); save.seen.photo = (save.seen.photo || 0) + 1; const z = c.world.zone, me = this.self, mine = !o || o.kind === 'm' || me, k = mine ? 'm:' + Date.now() : o.k, was = mine ? 0 : save.photos[k] || 0, n = o ? o.n : 1, name = o ? me ? o.kind === 's' ? `Me at ${o.name}` : `Me and ${/^(my |a )/i.test(o.name) ? o.name.toLowerCase() : `the ${o.name.replace(/^the /i, '')}`}` : o.name : me ? 'Me!' : z.name;
    const rec = { k, name, n, z: z.id, t: Date.now(), url, fact: o?.fact || '' }, better = mine || n >= was; if (better) shelf.put(rec); if (!mine) save.photos[k] = Math.max(was, n); store(); if (mine) this.trim(); this.last = { ...rec, o, self: me }; const gain = !mine && !was ? 3 + (n === 3 ? 2 : 0) : !mine && n > was ? 2 : 0; if (gain) c.missions.award(gain);
    $('#po-img').src = url; $('#po-t').textContent = name; $('#po-s').innerHTML = o ? stars(n) : ''; $('#po-f').textContent = rec.fact; $('#po-n').textContent = mine ? '' : !was ? 'New in your album!' : n > was ? 'Your best one yet!' : ''; const P1 = $('#pola'); P1.style.setProperty('--r', (Math.random() * 6 - 3).toFixed(1) + 'deg'); setTimeout(() => { P1.classList.add('on'); if (n === 3 && o) sfx.find(); else sfx.pop(); say(o ? `${n === 3 ? 'Wow, perfect! ' : n === 2 ? 'Great picture! ' : 'Nice! '}${me ? 'You and the ' + o.name : o.name}! ${n < 3 && !was ? 'Get closer for more stars!' : rec.fact}` : 'Click! Nice picture!', true); }, 260); c.missions.job?.shot?.(this.last);
  }
  async trim() { const L = (await shelf.all()).filter(p => p.k.startsWith('m:') && p.k !== 'm:license'); for (const p of L.slice(30)) shelf.del(p.k); }
  hideCard() { $('#pola').classList.remove('on'); this.card = false; }
  exit() { if (!this.on) return; sfx.tap(); this.on = false; this.hideCard(); this.c.player.group.visible = true; $('#ph-tip').classList.remove('on'); this.c.back(); }
}

/* ---------- the album ---------- */
export class Album {
  constructor(ui) {
    this.ui = ui; this.i = 0; this.L = []; $('#stk-tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { sfx.tap(); this.tab(b.dataset.t); } }); $('#pics').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { sfx.tap(); return this.view(b.dataset.k); } const m = e.target.closest('[data-n]'); if (m) { sfx.pop(); say(m.dataset.z ? `${m.dataset.n}! Look for it in ${m.dataset.z}.` : 'Hop out of your plane or car. Then your puppy comes along!', true); } });
    const tap = (s, f) => $(s).addEventListener('click', f); tap('#sv-l', () => this.go(-1)); tap('#sv-r', () => this.go(1)); let arm = 0; tap('#sv-del', () => { const b = $('#sv-del'); if (Date.now() - arm > 3000) { arm = Date.now(); b.classList.add('arm'); setTimeout(() => b.classList.remove('arm'), 3000); return sfx.tap(); } arm = 0; b.classList.remove('arm'); const p = this.L[this.i]; if (!p) return; sfx.whoosh(); shelf.del(p.k); this.L.splice(this.i, 1); this.fill(); if (!this.L.length) return this.ui.close(); this.go(0); });
  }
  tab(t) { this.t = t; document.querySelectorAll('#stk-tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); $('#book').hidden = t !== 'stk'; $('#pics').hidden = t !== 'pic'; $('#days').hidden = t !== 'day'; if (t === 'pic') this.load(); if (t === 'day') this.ui.day.cal(); }
  async load() { this.L = await shelf.all(); this.fill(); }
  fill() {
    const L = this.L, by = new Map(L.map(p => [p.k, p])), card = p => `<button class="pc2" data-k="${p.k}"><img src="${p.url}" alt="" draggable="false"><b>${p.name}</b><span class="ts">${p.k[0] === 'm' ? '' : stars(p.n)}</span></button>`, A = BEASTS.map(([z, n]) => by.get('a:' + n) ? card(by.get('a:' + n)) : `<button class="pc2 no" data-n="${n}" data-z="${z ? zoneById(z).name : ''}"><em>${save.photos['a:' + n] ? icon('star') : '?'}</em><b>${n}</b><span>${z ? zoneById(z).name : 'Hop out!'}</span></button>`), S = L.filter(p => p.k[0] === 's'), M = L.filter(p => p.k[0] === 'm' || p.k[0] === 'a' && !BEASTS.some(b => 'a:' + b[1] === p.k)), n = BEASTS.filter(b => by.has('a:' + b[1])).length;
    this.L = [...BEASTS.map(b => by.get('a:' + b[1])).filter(Boolean), ...S, ...M]; const pg = (t, c, h) => `<div class="pg"><h3>${t}<span>${c}</span></h3><div class="pix">${h}</div></div>`; $('#pics').innerHTML = `${L.length ? '' : `<p class="ph0">${icon('camera')}<span>Press the camera in the game to take a picture!</span></p>`}${M.length ? pg('My pictures', M.length, M.map(card).join('')) : ''}${S.length ? pg('Places', S.length, S.map(card).join('')) : ''}${pg('Animals', `${n} / ${BEASTS.length}`, A.join(''))}`;
  }
  view(k) { this.i = Math.max(0, this.L.findIndex(p => p.k === k)); this.ui.open('shot'); this.go(0); }
  go(d) { const n = this.L.length; if (!n) return; if (d) sfx.tap(); this.i = (this.i + d + n) % n; const p = this.L[this.i]; $('#sv-img').src = p.url; $('#sv-t').textContent = p.name; $('#sv-s').innerHTML = p.k[0] === 'm' ? '' : stars(p.n); $('#sv-f').textContent = p.fact || zoneById(p.z)?.name || ''; if (d || p.fact) say(`${p.name}. ${p.fact}`, true); }
}
