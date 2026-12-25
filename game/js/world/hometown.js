// Your own island: squares with the things you put there, roads that join up by themselves, people who move in, and little cars.
import { THREE, Kit, TAU, clamp, lerp, damp, wrapAngle, kitMat } from '../util.js';
import { folk, wave, bubble } from '../jobkit.js';
import { vehicleGeo } from '../vehicles.js';
import { save, store } from '../save.js';
import { sfx } from '../audio.js';
import { ITEMS, C } from './homekit.js';
import { LIVE } from './homelive.js';
export const COLS = 26, ROWS = 18, X0 = -COLS * C / 2, Z0 = -ROWS * C / 2, RING = { x: 700, z: 530, r: 110 }, GIFT = 30;
export const LEVELS = [0, 10, 30, 60, 100, 150, 220, 300, 400, 550], RANK = ['Beach camp', 'Little village', 'Happy village', 'Small town', 'Big town', 'Fun city', 'Super city', 'Wonder city', 'Star island', 'Dream island'];
const N = COLS * ROWS, PI = Math.PI, V = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]], any = a => a[Math.floor(Math.random() * a.length)];
const START = 'road.12.17.0.0;road.12.16.0.0;road.12.15.0.0;road.12.14.0.0;road.12.13.0.0;tent.13.14.0.0;pond.10.14.0.0;palm.14.14.0.0;palm.11.15.0.0;palm.13.16.0.0;palm.11.13.0.0';
// the first time there is only a tent, a pond, some palms and a road
export const home = () => { const h = save.home; if (!h.lv) { h.lv = 1; if (!h.c) h.c = START; Object.assign(h.had, { tent: 1, pond: 1, palm: 1, road: 1 }); } return h; };

/* ---------- models are made once and kept ---------- */
const made = new Map(); let pane = null; const glass = () => { if (!pane) { pane = new THREE.MeshBasicMaterial({ color: '#ffdf87' }); pane.userData.keep = true; } return pane; };
export function model(id, v = 0) { const D = ITEMS[id], k = id + v % D.v; let o = made.get(k); if (!o) { const a = new Kit(), l = new Kit(); D.draw(a, l, v % D.v); o = { m: a.geometry(), l: l.p.length ? l.geometry() : null }; o.m.userData.keep = true; if (o.l) o.l.userData.keep = true; made.set(k, o); } return o; }
const NIL = { near: false, P: new THREE.Vector3(1e4, 0, 1e4), foot: false, sp: 0, night: 0, fx: null, loud: false, at: () => new THREE.Vector3(), win() { }, lap() { }, go() { }, shout() { } };
// one item with everything that moves on it, also for its picture in the shop
export function build(id, v = 0, ang = 0) { const D = ITEMS[id], o = { id, g: new THREE.Group(), ang }, q = model(id, v), m = new THREE.Mesh(q.m, kitMat()); m.castShadow = m.receiveShadow = true; o.g.add(m); if (q.l) { o.l = new THREE.Mesh(q.l, glass()); o.l.visible = false; o.g.add(o.l); } o.live = LIVE[D.live]?.(o); o.live?.tick(1.2, .02, NIL); return o; }

/* ---------- names for the people ---------- */
const NAMES = ['Mia', 'Leo', 'Zoe', 'Max', 'Lily', 'Finn', 'Ruby', 'Sam', 'Ella', 'Theo', 'Nora', 'Jack', 'Luna', 'Ben', 'Ivy', 'Gus', 'Rosa', 'Kai', 'Maya', 'Otto', 'Bella', 'Toby', 'Daisy', 'Omar', 'Penny', 'Hugo'];
const PET = { ghost: 'Boo', witch: 'Winnie', robot: 'Beep', dino: 'Rex', monkey: 'Coco', frog: 'Hop', sprout: 'Sprout', ginger: 'Ginger', queen: 'Queen Cupcake', clown: 'Bobo', cat: 'Whiskers', puppy: 'Biscuit', farmer: 'Farmer Joy' };

export class Town {
  constructor(w) {
    this.w = w; this.y = w.h(0, 0); this.g = new THREE.Group(); w.g.add(this.g); this.items = []; this.grid = new Array(N).fill(null); this.boxes = new Map(); this.decks = []; this.inst = new Map(); this.people = []; this.cars = []; this.cx = this.cz = 0; this.t = 0; this.f = null; this.on = null; this.load(home().c); for (const id in save.home.big) this.w.big?.(id, true);
  }
  /* ---------- squares ---------- */
  size(id, r) { const D = ITEMS[id]; return r % 2 ? [D.d, D.w] : [D.w, D.d]; }
  mid(id, x, z, r) { const [a, b] = this.size(id, r); return [X0 + (x + a / 2) * C, Z0 + (z + b / 2) * C]; }
  cells(id, x, z, r) { const [a, b] = this.size(id, r), L = []; for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) L.push((z + j) * COLS + x + i); return L; }
  free(id, x, z, r, skip) { const [a, b] = this.size(id, r); return x >= 0 && z >= 0 && x + a <= COLS && z + b <= ROWS && this.cells(id, x, z, r).every(i => !this.grid[i] || this.grid[i] === skip); }
  cell(x, z) { const i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C); return i < 0 || j < 0 || i >= COLS || j >= ROWS ? -1 : j * COLS + i; }
  xz(i) { return [X0 + (i % COLS + .5) * C, Z0 + (Math.floor(i / COLS) + .5) * C]; }
  road(i, j) { return i >= 0 && j >= 0 && i < COLS && j < ROWS && this.grid[j * COLS + i]?.id === 'road'; }
  // the free place closest to (px, pz). It likes to stand with its front door at a road
  find(id, px, pz, r = 0) {
    let best = null, bd = 1e9; const [a, b] = this.size(id, r), D = ITEMS[id]; for (let z = 0; z + b <= ROWS; z++) for (let x = 0; x + a <= COLS; x++) { const [mx, mz] = this.mid(id, x, z, r); let d = Math.hypot(mx - px, mz - pz); if (d > bd + 60 || !this.free(id, x, z, r)) continue; if (!D.brush && r === 0) for (let i = 0; i < a; i++) if (this.road(x + i, z + b)) { d -= 60; break; } if (d < bd) { bd = d; best = { x, z, r }; } } return best;
  }
  /* ---------- things ---------- */
  add(id, x, z, r = 0, v = 0, pop = true) {
    const D = ITEMS[id], [cx, cz] = this.mid(id, x, z, r), it = { id, x, z, r, v: v % D.v, D, cx, cz, ang: PI + r * PI / 2, k: pop ? 0 : 1, kv: 0 }; for (const i of this.cells(id, x, z, r)) this.grid[i] = it; this.items.push(it); if (id === 'road') { this.roadD = true; it.k = 1; } else if (D.brush) this.instD = true; else this.raise(it); this.dirty = true; return it;
  }
  raise(it) { const o = build(it.id, it.v, it.ang); it.o = o; o.g.position.set(it.cx, this.y, it.cz); o.g.rotation.y = it.ang; this.g.add(o.g); it.far = it.D.wow ? 2200 : 1100; }
  sink(it) { if (!it.o) return; const g = it.o.g; g.removeFromParent(); g.traverse(m => { if (m.isMesh && !m.geometry.userData.keep) m.geometry.dispose(); }); it.o = null; }
  remove(it) { for (const i of this.cells(it.id, it.x, it.z, it.r)) if (this.grid[i] === it) this.grid[i] = null; this.items.splice(this.items.indexOf(it), 1); this.sink(it); if (it.id === 'road') this.roadD = true; else if (it.D.brush) this.instD = true; this.dirty = true; }
  move(it, x, z, r) { for (const i of this.cells(it.id, it.x, it.z, it.r)) if (this.grid[i] === it) this.grid[i] = null; Object.assign(it, { x, z, r }); [it.cx, it.cz] = this.mid(it.id, x, z, r); it.ang = PI + r * PI / 2; for (const i of this.cells(it.id, x, z, r)) this.grid[i] = it; if (it.o) { it.o.ang = it.ang; it.o.g.position.set(it.cx, this.y, it.cz); it.o.g.rotation.y = it.ang; } if (it.id === 'road') this.roadD = true; else if (it.D.brush) this.instD = true; this.dirty = true; }
  paint(it) { it.v = (it.v + 1) % it.D.v; if (it.D.brush) this.instD = true; else { this.sink(it); this.raise(it); } it.k = .8; }
  code() { return this.items.map(o => [o.id, o.x, o.z, o.r, o.v].join('.')).join(';'); }
  // only what is different is built again
  load(c) { const S0 = (c || '').split(';'), want = new Set(S0); for (const it of [...this.items]) { const k = [it.id, it.x, it.z, it.r, it.v].join('.'); if (!want.delete(k)) this.remove(it); } for (const s of want) { const [id, x, z, r, v] = s.split('.'), D = ITEMS[id]; if (!D || D.big) continue; const q = [+x || 0, +z || 0, (+r || 0) % 4]; if (this.free(id, ...q)) this.add(id, ...q, +v || 0, false); } this.sync(); this.crowd(true); }
  /* ---------- stars and hearts ---------- */
  get hearts() { let n = 0; for (const o of this.items) n += o.D.p; for (const id in save.home.big) n += ITEMS[id]?.p || 0; return n; }
  get wallet() { return Math.max(0, save.stars + GIFT - this.hearts); }
  get level() { const h = this.hearts; let n = 0; while (n < LEVELS.length && h >= LEVELS[n]) n++; return n; }
  count(id) { return this.items.reduce((n, o) => n + (o.id === id), 0) + (save.home.big[id] ? 1 : 0); }
  keep() { save.home.c = this.code(); save.home.t = Date.now(); store(); }
  // somebody wishes for something new that you can get
  wish(force) { const H = save.home; if (H.w && ITEMS[H.w] && !force && !this.count(H.w)) return H.w; const L = Object.values(ITEMS).filter(D => D.p > 1 && D.lv <= Math.max(H.lv, 1) && !this.count(D.id) && D.id !== H.w).sort((a, b) => a.p - b.p), have = this.wallet, ok = L.filter(D => D.p <= Math.max(8, have)); H.w = any((ok.length ? ok : L).slice(-7))?.id || ''; return H.w; }
  /* ---------- after a change: walls, ramps, roads ---------- */
  sync() {
    if (!this.dirty) return; this.dirty = false; const w = this.w; this.boxes = new Map(); this.decks = []; w.pads = w.pads.filter(p => !p.home); w.loops = w.loops.filter(l => !l.mine);
    for (const it of this.items) { const { D } = it, c = Math.cos(it.ang), s = Math.sin(it.ang), at = (x, z) => [it.cx + x * c + z * s, it.cz - x * s + z * c]; for (const b of D.box || []) { const [x, z] = at(b[0], b[1]); w.solid(x, z, b[2], b[3], b[4], { y0: this.y, ry: it.ang, bot: b[5] ?? -6, into: this.boxes }); } if (D.pad) { const [x, z] = at(D.pad[0], D.pad[2]); w.pads.push({ x, z, y: this.y + D.pad[1], r: D.pad[3], sq: 0, m: { scale: { y: 1 } }, home: true }); this.decks.push({ x, z, w: D.pad[3], l: D.pad[3], h: 0, y: this.y + D.pad[1], c: 1, s: 0, flat: 1 }); } for (const d of D.deck || []) { const [x, z] = at(d[0], d[1]), a = it.ang + d[5]; this.decks.push({ x, z, w: d[2], l: d[3], h: d[4], y: this.y + .6, c: Math.cos(a), s: Math.sin(a) }); } if (D.loop) { const [x, z] = at(D.loop[0], D.loop[1]), a = it.ang + D.loop[2]; w.loops.push({ x, z, ry: a, R: D.loop[3], y: this.y + .6, w: 15, off: D.loop[4], c: Math.cos(a), s: Math.sin(a), mine: true }); } }
    if (this.roadD) { this.roadD = false; this.pave(); } this.img = null; this.crowd();
  }
  floor(x, z, y, g) { for (const d of this.decks) { const dx = x - d.x, dz = z - d.z, lx = dx * d.c - dz * d.s, lz = dx * d.s + dz * d.c; if (Math.abs(lx) > d.w || Math.abs(lz) > d.l) continue; const t = d.y + (d.h ? d.h * Math.pow(1 - Math.abs(lz) / d.l, 1.15) : 0); if (t > g && y > t - (d.flat ? 5.5 : 7)) g = t; } return g; }
  /* ---------- roads ---------- */
  pave() {
    this.rm?.removeFromParent(); this.rm?.geometry.dispose(); this.rm = null; const k = new Kit(), R = this.items.filter(o => o.id === 'road'); if (!R.length) return void this.motor(R); const A = '#5b616d', P = ['#d3d9e2', '#d3d9e2'], L = '#ffffff', Y = '#ffd34a', H = 13;
    for (const o of R) {
      const x = o.cx, z = o.cz, j = DIR.map(([a, b]) => this.road(o.x + a, o.z + b) || (o.x + a < 0 || o.z + b < 0 || o.x + a >= COLS || o.z + b >= ROWS) && (this.road(o.x - a, o.z - b) || !this.road(o.x + b, o.z + a) && !this.road(o.x - b, o.z - a))), n = j.filter(Boolean).length; k.box(C, .3, C, P, x, 0, z); if (n < 2) k.cyl(n ? H : 17, n ? H : 17, .1, A, x, .3, z, 22); else if (n === 2 && j[0] !== j[2]) k.cyl(H, H, .1, A, x, .3, z, 22); else k.box(H * 2, .1, H * 2, A, x, .3, z);
      j.forEach((on, q) => { if (!on) return; const [a, b] = DIR[q], out = !this.road(o.x + a, o.z + b), len = out ? (a ? RING.x + X0 : RING.z + Z0) + C / 2 - 6 : C / 2, mx = x + a * len / 2, mz = z + b * len / 2; if (out) { const e = len - 8; k.box(a ? e - C / 2 : C, .3, a ? C : e - C / 2, P, x + a * (e + C / 2) / 2, 0, z + b * (e + C / 2) / 2); } k.box(a ? len : H * 2, .1, a ? H * 2 : len, A, mx, .3, mz); for (let d = n > 2 ? 17 : 5.5; d < len; d += 11) k.box(a ? 5 : .8, .06, a ? .8 : 5, Y, x + a * d, .4, z + b * d); if (n > 2) for (let i = -2; i < 3; i++) k.box(a ? 4 : 2.6, .06, a ? 2.6 : 4, L, x + a * 17.6 + (a ? 0 : i * 4.8), .42, z + b * 17.6 + (a ? i * 4.8 : 0)); });
      if (n === 2 && j[0] === j[2]) { const v = j[0]; for (const s of [1, -1]) k.box(v ? .7 : C, .06, v ? C : .7, L, x + (v ? s * 11.6 : 0), .4, z + (v ? 0 : s * 11.6)); }
    }
    this.rm = new THREE.Mesh(k.geometry(), kitMat()); this.rm.receiveShadow = true; this.rm.position.y = this.y; this.g.add(this.rm); this.motor(R);
  }
  // little cars, as many as the roads can take
  motor(R) {
    const n = Math.min(this.w.q.trees < .5 ? 3 : 7, Math.floor(R.length / 5)), IDS = ['taxi', 'icecream', 'bus', 'buggy', 'police', 'pickup', 'fire']; while (this.cars.length > n) this.junk(this.cars.pop());
    while (this.cars.length < n) { const id = IDS.find(i => !this.cars.some(c => c.id === i)) || 'taxi', g = vehicleGeo(id), m = new THREE.Mesh(g.geo, g.mat); m.castShadow = true; m.scale.setScalar(1.1); this.g.add(m); const o = { id, m, x: 0, z: 0, h: 0, D: 1e4, fy: this.y, v: 0, u: 0, sp: 13 + Math.random() * 5, off: 0 }; this.cars.push(o); this.w.traffic.push(o.tr = { id, L: [o], wet: false }); }
    for (const o of this.cars) { if (o.i !== undefined && this.grid[o.i]?.id === 'road') continue; const c = any(R); o.i = c.z * COLS + c.x; o.a = any(DIR); o.b = null; o.u = Math.random(); }
  }
  junk(o) { o.m.removeFromParent(); const T = this.w.traffic, i = T.indexOf(o.tr); if (i >= 0) T.splice(i, 1); }
  ways(i, a) { const x = i % COLS, z = Math.floor(i / COLS), L = DIR.filter(d => this.road(x + d[0], z + d[1]) && !(a && d[0] === -a[0] && d[1] === -a[1])); return L.length ? any(L) : a ? [-a[0], -a[1]] : DIR[0]; }
  drive(o, dt, p) {
    if (o.off > 0) { o.off -= dt; o.m.visible = false; o.D = 1e4; return; } o.m.visible = true; if (this.grid[o.i]?.id !== 'road') return; o.b = o.b || this.ways(o.i, o.a); let stop = false; if (p) { const dx = p.x - o.x, dz = p.z - o.z, d = o.D = Math.hypot(dx, dz); if (d < 24 && p.y < this.y + 14 && -(Math.sin(o.h) * dx + Math.cos(o.h) * dz) > d * .35) { stop = true; if (!(o.hk > 0)) { o.hk = 5; sfx.honk(1.3); } } } o.hk -= dt; for (const q of this.cars) if (q !== o && !(q.off > 0)) { const dx = q.x - o.x, dz = q.z - o.z, d = Math.hypot(dx, dz); if (d < 19 && -(Math.sin(o.h) * dx + Math.cos(o.h) * dz) > d * .75 && Math.abs(wrapAngle(q.h - o.h)) < 1.9) stop = true; }
    o.v = damp(o.v, stop ? 0 : o.sp, stop ? 6 : 2, dt); o.u += o.v * dt / C; while (o.u >= 1) { o.u -= 1; const n = o.i + o.b[0] + o.b[1] * COLS; if (this.grid[n]?.id === 'road' && !(Math.abs(n % COLS - o.i % COLS) > 1)) { o.i = n; o.a = o.b; o.b = this.ways(n, o.a); } else { o.a = [-o.b[0], -o.b[1]]; o.b = this.ways(o.i, o.a); break; } }
    const [cx, cz] = this.xz(o.i), [ax, az] = o.a, [bx, bz] = o.b, h = C / 2, k = 6.4, back = ax === -bx && az === -bz, x0 = cx - ax * h - az * k, z0 = cz - az * h + ax * k, x2 = cx + bx * h - bz * k, z2 = cz + bz * h + bx * k, x1 = back ? cx + ax * 10 : ax === bx && az === bz ? (x0 + x2) / 2 : cx - az * k - bz * k, z1 = back ? cz + az * 10 : ax === bx && az === bz ? (z0 + z2) / 2 : cz + ax * k + bx * k, u = clamp(o.u), i = 1 - u; o.x = i * i * x0 + 2 * i * u * x1 + u * u * x2; o.z = i * i * z0 + 2 * i * u * z1 + u * u * z2; const dx = i * (x1 - x0) + u * (x2 - x1), dz = i * (z1 - z0) + u * (z2 - z1); if (dx * dx + dz * dz > .01) o.h = Math.atan2(-dx, -dz); o.m.position.set(o.x, this.y + .4, o.z); o.m.rotation.y = o.h;
  }
  /* ---------- the people ---------- */
  crowd(all) {
    const cap = this.w.q.trees >= 1 ? 26 : this.w.q.trees > .5 ? 18 : 10, L = []; for (const it of this.items) (it.D.folk || []).forEach((k, i) => L.push({ key: it.id + it.x + '.' + it.z + '.' + i, k, it, i })); const S1 = new Map(this.people.map(p => [p.key, p])), W0 = L.slice(-cap);
    for (const p of [...this.people]) if (!W0.some(q => q.key === p.key)) { p.m.removeFromParent(); this.people.splice(this.people.indexOf(p), 1); } W0.forEach(q => { const old = S1.get(q.key); if (old && this.people.includes(old)) { old.it = q.it; return; } const n = q.it.x * 7 + q.it.z * 3 + q.i * 5, m = folk(q.k, n % 12, q.k === 'ghost' ? 3.2 : 2.75), p = { key: q.key, m, kind: q.k, it: q.it, name: PET[q.k] || NAMES[n % NAMES.length], res: true, h: 0, T: Math.random() * 3, way: null, happy: all ? 0 : 4, ox: (Math.random() < .5 ? -1 : 1) * (15.5 + Math.random() * 3), oz: (Math.random() < .5 ? -1 : 1) * (15.5 + Math.random() * 3), sp: 4.6 + Math.random() * 2.4 }; const [x, z] = this.door(q.it); m.position.set(x + (q.i - 1) * 5, this.y + .4, z); p.at = m.position; this.g.add(m); this.people.push(p); });
    for (const p of this.people) { p.way = null; p.T = Math.min(p.T, 2 + Math.random() * 3); } this.star();
  }
  door(it) { const c = Math.cos(it.ang), s = Math.sin(it.ang), z = -(it.D.d * C / 2 - 6); return [it.cx + z * s, it.cz + z * c]; }
  pass(i) { const o = this.grid[i]; return !o || o.D.soft; }
  // every square you can walk to from here, with the way back
  reach(i) { const F = new Int16Array(N).fill(-1), q = [i]; F[i] = i; for (let h = 0; h < q.length; h++) { const a = q[h], x = a % COLS, z = Math.floor(a / COLS); for (const [dx, dz] of DIR) { const X = x + dx, Z = z + dz, b = Z * COLS + X; if (X < 0 || Z < 0 || X >= COLS || Z >= ROWS || F[b] >= 0 || !this.pass(b)) continue; F[b] = a; q.push(b); } } return { F, q }; }
  around(it) { const [a, b] = this.size(it.id, it.r), L = []; for (let i = -1; i <= a; i++) for (let j = -1; j <= b; j++) if ((i < 0 || i === a) !== (j < 0 || j === b)) { const X = it.x + i, Z = it.z + j; if (X >= 0 && Z >= 0 && X < COLS && Z < ROWS) L.push(Z * COLS + X); } return L; }
  walk(p) {
    let i = this.cell(p.at.x, p.at.z); if (i < 0 || !this.pass(i)) { i = this.around(p.it).find(q => this.pass(q)) ?? -1; if (i < 0) { p.T = 8; return; } } const { F, q } = this.reach(i), L = this.items.filter(o => o !== p.it && /fun|zoo|town/.test(o.D.cat)), go = Math.random() < .7 && L.length ? any(L) : Math.random() < .3 ? p.it : null, ok = go ? this.around(go).filter(c => F[c] >= 0) : q.filter(c => c !== i && !(this.grid[c]?.id === 'road')); if (!ok.length) { p.T = 3; return; } let c = any(ok), W1 = [], s = 0; while (c !== i && s++ < 500) { W1.push(c); c = F[c]; } if (!W1.length || W1.length > 26) { p.T = 1; return; } p.way = W1.reverse().map(c => { const [x, z] = this.xz(c); return [x + p.ox, z + p.oz]; }); p.see = go; p.at.y = this.y + .4;
  }
  star() { for (const p of this.people) if (p.b) { p.m.remove(p.b); p.b = null; p.need = false; } const p = this.wisher = this.people[0]; if (!p || !save.home.w) return; p.b = bubble('!', { bg: '#ffd12e', fg: '#0b2a6b', w: 7.5, y: 9.4 }); p.m.add(p.b); }
  live(p, dt, t, P) {
    const m = p.m, d = P ? Math.hypot(P.x - m.position.x, P.z - m.position.z) : 1e4, close = d < 17 && P.y < this.y + 20; if (p.b) p.b.position.y = 9.4 + Math.sin(t * 4) * .5; if (p.happy > 0) p.happy -= dt; if (close || p.busy) { p.h = Math.atan2(m.position.x - P.x, m.position.z - P.z); wave(m, t, p.happy > 0); p.T = Math.max(p.T, 1.2); }
    else if (p.way) { const [x, z] = p.way[0], dx = x - m.position.x, dz = z - m.position.z, l = Math.hypot(dx, dz); if (l < 1.2) { p.way.shift(); if (!p.way.length) { p.way = null; p.T = 4 + Math.random() * 7; if (p.see) { p.happy = p.T; p.h = Math.atan2(m.position.x - p.see.cx, m.position.z - p.see.cz); } } } else { m.position.x += dx / l * p.sp * dt; m.position.z += dz / l * p.sp * dt; p.h = Math.atan2(-dx, -dz); m.body.position.y = Math.abs(Math.sin(t * 7 + m.ph)) * .5; m.body.rotation.z = Math.sin(t * 7 + m.ph) * .06; for (const a of m.arms) a.rotation.z = -a.sd * (.35 + Math.sin(t * 7 + m.ph + a.sd) * .18); } }
    else { if (p.happy > 0) wave(m, t, true); else { m.body.position.y = 0; m.body.rotation.z = 0; } if ((p.T -= dt) < 0) this.walk(p); }
    m.rotation.y = wrapAngle(m.rotation.y + wrapAngle(p.h - m.rotation.y) * (1 - Math.exp(-6 * dt)));
  }
  cheer() { for (const p of this.people) p.happy = 2.6; }
  // what somebody says when you talk to them
  chat(p) {
    const w = save.home.w && ITEMS[save.home.w], D = p.it.D, fun = this.items.filter(o => /fun|zoo/.test(o.D.cat)), f = fun.length && any(fun); if (p === this.wisher && w) return `I wish for ${an(w.n)}!`; this.cn = (this.cn ?? Math.floor(Math.random() * 9)) + 1; const L = [`Hi! I am ${p.name}. I live in the ${D.n.toLowerCase()}!`, f ? `The ${f.D.n.toLowerCase()} is so much fun!` : 'Can you build something fun to play with?', 'I love your island, Captain!', this.items.some(o => o.id === 'icecream') ? 'The ice cream here is the best!' : 'I would love some ice cream!', 'You are the best builder in the world!', this.people.length > 4 ? `We are ${this.people.length} friends on this island!` : 'Build more houses, then my friends can come too!']; return L[this.cn % L.length];
  }
  /* ---------- rides ---------- */
  rideAt(p) { for (const it of this.items) { const r = it.o?.live?.ride; if (!r) continue; const q = this.local(it, p.x, p.z), D = it.D; if (Math.abs(q.x) < D.w * C / 2 + 5 && Math.abs(q.z) < D.d * C / 2 + 5) return { fun: it, n: r.n }; } return null; }
  local(it, x, z) { const c = Math.cos(it.ang), s = Math.sin(it.ang), dx = x - it.cx, dz = z - it.cz; return { x: dx * c - dz * s, z: dx * s + dz * c }; }
  out(it, x, y, z) { const c = Math.cos(it.ang), s = Math.sin(it.ang); return new THREE.Vector3(it.cx + x * c + z * s, this.y + y, it.cz - x * s + z * c); }
  // sit down in a ride. The pilot gets a place for every moment until it is over
  board(it) { const r = it.o.live.ride; r.start?.(); let t = 0; return { it, cam: r.cam, next: dt => { t += dt; const a = t < r.T && it.o ? r.at(t) : null; return a ? { p: this.out(it, a.p.x, a.p.y, a.p.z), h: a.h + it.ang, pitch: a.pitch || 0 } : null; }, off: end => { if (end) r.done?.({ fx: this.w.fx, at: (x, y, z) => this.out(it, x, y, z) }); if (r.end && end) return this.out(it, ...r.end); const [x, z] = this.door(it), c = Math.cos(it.ang), s = Math.sin(it.ang); return new THREE.Vector3(x - s * 12, this.y, z - c * 12); } }; }
  // a piece of street or a free square close to a place
  street(x, z) { let b = null, d = 1e9; for (const o of this.items) if (o.id === 'road') { const q = Math.hypot(o.cx - x, o.cz - z); if (q < d) { d = q; b = o; } } if (!b) return null; const k = DIR.findIndex(([a, c]) => this.road(b.x + a, b.z + c)), [a, c] = DIR[k < 0 ? 0 : k]; return { x: b.cx - c * 6, z: b.cz + a * 6, h: Math.atan2(-a, -c) }; }
  clear(x, z) { let b = { x: 0, z: 0 }, d = 1e9; for (let i = 0; i < N; i++) { if (!this.pass(i)) continue; const [a, c] = this.xz(i), q = Math.hypot(a - x, c - z) + (this.grid[i] ? 30 : 0); if (q < d) { d = q; b = { x: a, z: c }; } } return b; }
  /* ---------- every frame ---------- */
  update(dt, cam, P) {
    this.sync(); const t = this.t += dt, w = this.w, n = w.sky.night, fx = w.fx, c0 = cam.position, f = this.f, D0 = Math.hypot(c0.x, c0.z), on = this.on; if (D0 > 6000) return; const lit = n > .28; let grow = this.instD;
    for (const it of this.items) {
      if (it.k !== 1 || it.kv) { it.kv += ((1 - it.k) * 210 - it.kv * 13) * Math.min(dt, .04); it.k += it.kv * Math.min(dt, .04); if (Math.abs(1 - it.k) < .002 && Math.abs(it.kv) < .02) { it.k = 1; it.kv = 0; } if (it.o) it.o.g.scale.set(1 + (1 - it.k) * -.4, Math.max(.02, it.k), 1 + (1 - it.k) * -.4); else grow = true; }
      const o = it.o; if (!o) continue; const d = Math.hypot(c0.x - it.cx, c0.z - it.cz, c0.y - this.y); if (o.l) o.l.visible = lit; o.g.visible = d < 5200; if (!o.live || d > it.far + 900 || !o.g.visible) continue;
      const c = o.c || (o.c = { ...NIL, P: new THREE.Vector3(), at: (x, y, z) => this.out(it, x, y, z) }), q = P && f ? this.local(it, P.x, P.z) : null; c.night = n; c.fx = fx; c.loud = d < it.far; c.near = !!q && Math.abs(q.x) < it.D.w * C / 2 + 24 && Math.abs(q.z) < it.D.d * C / 2 + 24 && P.y < this.y + 60; if (q) c.P.set(q.x, P.y - this.y, q.z); c.foot = !!f?.walk; c.sp = f ? Math.hypot(f.vel.x, f.vel.z) : 0; if (on) { c.win = on.win; c.lap = on.lap; c.go = on.go; c.shout = on.shout; } o.live.tick(t, dt, c);
    }
    if (grow) this.sow(); for (const m of this.inst.values()) if (m.l) m.l.visible = lit; if (this.rm) this.rm.visible = D0 < 5200; if (D0 < 2600) { for (const o of this.cars) this.drive(o, dt, P && f ? P : null); for (const p of this.people) this.live(p, dt, t, f ? P : null); } for (const p of w.pads) if (p.home && p.sq > 0) p.sq -= dt * 3; const G = this.gift; if (G) { G.t += dt; G.g.position.y = this.y + Math.max(0, 260 - G.t * 60); G.g.rotation.y = Math.sin(t) * .3; G.g.children[1].visible = G.g.position.y > this.y + 1; G.g.children[0].scale.setScalar(1 + (G.g.position.y <= this.y ? Math.sin(t * 5) * .05 : 0)); if (P && f && Math.hypot(P.x - G.g.position.x, P.z - G.g.position.z) < (f.walk ? 11 : 17) && P.y < this.y + 25 && G.g.position.y < this.y + 4) on?.gift(); }
  }
  // flowers, trees and other small things: one drawing for all of a kind
  sow() {
    this.instD = false; const L = new Map(); for (const it of this.items) if (it.D.brush && it.id !== 'road') { const k = it.id + '|' + it.v; (L.get(k) || L.set(k, []).get(k)).push(it); }
    for (const [k, o] of this.inst) if (!L.has(k) || L.get(k).length > o.n) { o.m.removeFromParent(); o.l?.removeFromParent(); o.m.dispose(); o.l?.dispose(); this.inst.delete(k); }
    for (const [k, A] of L) { let o = this.inst.get(k); if (!o) { const [id, v] = k.split('|'), q = model(id, +v), n = A.length + 12, mk = (g, mt) => { const m = new THREE.InstancedMesh(g, mt, n); m.frustumCulled = false; this.g.add(m); return m; }; o = { n, m: mk(q.m, kitMat()), l: q.l && mk(q.l, glass()) }; o.m.castShadow = o.m.receiveShadow = true; this.inst.set(k, o); } A.forEach((it, i) => { M.compose(V.set(it.cx, this.y, it.cz), Q.setFromAxisAngle(UP, it.ang), S.set(1, Math.max(.02, it.k), 1)); o.m.setMatrixAt(i, M); o.l?.setMatrixAt(i, M); }); for (const m of [o.m, o.l]) if (m) { m.count = A.length; m.instanceMatrix.needsUpdate = true; } }
  }
  // a present comes down by parachute, once a day
  present() { if (this.gift) return; const g = new THREE.Group(), k = new Kit().soft(11, 9, 11, 1, '#ff4d6d', 0, 4.5, 0).box(2.4, 9.3, 11.4, '#ffd12e', 0, 0, 0).box(11.4, 9.3, 2.4, '#ffd12e', 0, 0, 0), c = new Kit(); for (const s of [1, -1]) k.torus(2.6, .8, '#ffd12e', s * 2.4, 10.4, 0, 0, 0, 0, 14); for (let i = 0; i < 8; i++) c.add(new THREE.SphereGeometry(17, 3, 7, i / 8 * TAU, TAU / 8, 0, PI * .42), i % 2 ? '#ffffff' : '#35b6ff', 0, 21, 0).bar([Math.cos(i / 8 * TAU) * 16, 26, Math.sin(i / 8 * TAU) * 16], [0, 10, 0], .2, '#ffffff', 3); g.add(k.mesh(), c.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))); let best = null; for (let r = 0; r < 12 && !best; r++) for (let n = 0; n < 12 && !best; n++) { const i = (12 + Math.round((Math.random() - .5) * r * 2)) + (12 + Math.round((Math.random() - .5) * r)) * COLS; if (i >= 0 && i < N && !this.grid[i]) best = this.xz(i); } const [x, z] = best || [X0 - 20, 0]; g.position.set(x, this.y + 260, z); this.g.add(g); this.gift = { g, t: 0 }; }
  open() { const G = this.gift; if (!G) return null; this.gift = null; const p = G.g.position.clone(); G.g.removeFromParent(); G.g.traverse(m => m.geometry?.dispose()); return p; }
  // a tiny map for the corner of the screen
  map() { if (this.img) return this.img; const c = this.img = document.createElement('canvas'), k = 8; c.width = COLS * k; c.height = ROWS * k; const x = c.getContext('2d'), P = { home: '#ff5648', fun: '#ff5fc0', zoo: '#ffb31a', town: '#2f8bff', green: '#2f9a4a' }; for (const it of this.items) { const [a, b] = this.size(it.id, it.r), r = it.id === 'road'; x.fillStyle = r ? '#5b616d' : P[it.D.cat]; x.fillRect(it.x * k + (r ? 0 : 1), it.z * k + (r ? 0 : 1), a * k - (r ? 0 : 2), b * k - (r ? 0 : 2)); } return c; }
  dispose() { for (const o of this.inst.values()) { o.m.dispose(); o.l?.dispose(); } }
}
export const an = n => /^(Horses|Giraffes|Elephants|Monkeys|Penguins|Polar bears|Kangaroos|Dinosaurs|Puppies|Fireworks|Flowers|Sunflowers|Rocks|Street lamps|Benches|Balloons|Toy bricks|Crayons|Lollipops|Whales)$/.test(n) ? n.toLowerCase() : /^Statue of you/.test(n) ? 'a statue of you' : /^(Police)$/.test(n) ? 'a police station' : (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + (n === 'Eiffel Tower' ? n : n.toLowerCase());
