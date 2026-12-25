// A farm field made of little squares: plow it, plant it, water it, watch it grow and harvest it.
import { THREE, Kit, kitMat, clamp, lerp, damp, canvasTex, TAU, rng } from './util.js';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), E = new THREE.Euler();
// light models: there are hundreds of each
export const CROPS = {
  wheat: () => { const k = new Kit(), r = rng(3); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, d = i % 3 * 1.2 + .5, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 4.6 + r() * 1.6, X = x * 1.35 + .5 * (r() - .5); k.bar([x, 0, z], [X, h, z * 1.35], .17, '#d9b23e', 3).cone(.5, 2.4, ['#d99a1c', '#ffe48a'], X, h - .5, z * 1.35, 4); } return k; },
  corn: () => { const k = new Kit(); for (const [x, z, h, a] of [[-1.3, .4, 9, 0], [1.4, -.4, 10.6, 1.3]]) { k.cyl(.24, .36, h, '#5fa53a', x, 0, z, 4).cone(.4, 2, '#e8cf7a', x, h - .3, z, 4); for (let i = 0; i < 6; i++) { const b = a + i * 2.4, y = 1.6 + i * 1.25; k.at(x, y, z, 0, -b, .62, 1, q => q.cone(.62, 3.2, ['#4d9a30', '#9bdc68'], .1, 0, 0, 3, 0, 0, -1.35)); } k.cone(.62, 2.4, '#ffd23c', x + Math.cos(a) * .6, h * .5, z + Math.sin(a) * .6, 5); } return k; },
  carrot: () => { const k = new Kit(); for (const [x, z] of [[-1.7, -1.5], [1.7, -1.3], [0, 1.6]]) { k.cone(1, 1.5, '#ff8a1f', x, 0, z, 6); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; k.bar([x, .9, z], [x + Math.cos(a) * 1.5, 3.8 + i % 2, z + Math.sin(a) * 1.5], .3, ['#3f9a3c', '#8bdc62'], 3, .1); } } return k; },
  pumpkin: () => { const k = new Kit(); for (const [x, z, s] of [[-.8, .3, 1.15], [1.9, -1.4, .75]]) { for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; k.ball(1.35 * s, ['#e86a10', '#ff9a35'], x + Math.cos(a) * .8 * s, 1.35 * s, z + Math.sin(a) * .8 * s, 1, 1.1, 1, 6); } k.cyl(.18 * s, .3 * s, 1 * s, '#4d7a2a', x, 2.4 * s, z, 4); } for (let i = 0; i < 4; i++) { const a = i * 1.6 + .4; k.cone(1.4, .7, ['#3f8a35', '#6cc04a'], Math.cos(a) * 3, .1, Math.sin(a) * 2.8, 5); } return k; },
  berry: () => { const k = new Kit(), r = rng(7); for (const [x, z] of [[-1.7, -1.3], [1.6, -1.6], [0, 1.6]]) { k.ball(1.7, ['#2f8a3a', '#6fd05a'], x, .8, z, 1, .7, 1, 7); for (let i = 0; i < 5; i++) { const a = r() * TAU; k.cone(.5, 1, '#ff2f4a', x + Math.cos(a) * 1.5, .8 + r() * .7, z + Math.sin(a) * 1.5, 4, Math.PI); } } return k; },
  sun: () => { const k = new Kit(); for (const [x, z, h] of [[-1.5, 0, 9], [1.5, .8, 10.5]]) { k.cyl(.24, .34, h, '#4d9a30', x, 0, z, 4).at(x + .2, h * .4, z, 0, 0, -.9, 1, q => q.cone(.8, 2.4, '#5fb03c', 0, 0, 0, 3)).at(x - .2, h * .6, z, 0, 0, .9, 1, q => q.cone(.8, 2.4, '#5fb03c', 0, 0, 0, 3)); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; k.at(x, h, z + .1, 0, 0, a, 1, q => q.cone(.62, 1.7, '#ffcf1f', 0, 1, 0, 3)); } k.cyl(1.25, 1.25, .5, '#6b4020', x, h, z + .35, 9, Math.PI / 2); } return k; },
  cabbage: () => { const k = new Kit(); for (const [x, z] of [[-1.7, -1.4], [1.7, -1.4], [0, 1.6]]) k.ball(1.15, ['#7fc25a', '#c8f0a0'], x, 1.1, z, 1, .95, 1, 7).cone(1.9, 1.2, ['#4d9a3c', '#8bd05a'], x, .1, z, 6); return k; }
};
const PX = 32, SOIL = ['#8bbf55', '#7a4d2b', '#7a4d2b', '#5a3820', '#6b4527', '#d9b55a'];
export class Field {
  static kit(c) { return CROPS[c](); }
  constructor(w, x, z, nx, nz, cs, crop, state = 4) {
    this.w = w; this.x = x; this.z = z; this.nx = nx; this.nz = nz; this.cs = cs; this.crop = crop; this.y = w.h(x, z); this.C = []; this.busy = new Set(); this.on = null; this.T = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) this.C.push({ i, j, n: j * nx + i, x: x + (i - (nx - 1) / 2) * cs, z: z + (j - (nz - 1) / 2) * cs, s: state, g: state === 4 ? 1 : 0, sq: 0, wait: 0 });
    this.tex = canvasTex(nx * PX, nz * PX, () => { }); this.tex.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(nx * cs, nz * cs).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: this.tex })); m.position.set(x, this.y + .35, z); m.receiveShadow = true; w.g.add(m); this.ground = m;
    this.m = new THREE.InstancedMesh(new THREE.BufferGeometry(), kitMat(), this.C.length * 4); this.m.castShadow = this.m.receiveShadow = true; this.m.frustumCulled = false; w.g.add(this.m); this.setCrop(crop);
    w.anim((t, dt, pl) => this.update(t, dt, pl));
  }
  setCrop(c) { this.crop = c; this.m.geometry.dispose(); this.m.geometry = CROPS[c]().geometry(); this.paintAll(); for (const o of this.C) this.grow(o); this.m.instanceMatrix.needsUpdate = true; }
  paintAll() { for (const o of this.C) this.draw(o); }
  draw(o) { const c = this.tex.image.getContext('2d'), X = o.i * PX, Y = o.j * PX, s = o.s; c.fillStyle = SOIL[s]; c.fillRect(X, Y, PX, PX); const r = rng(o.n * 7 + s); if (s === 0) for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#a3d46a' : '#6fa53f'; c.fillRect(X + r() * PX, Y + r() * PX, 3, 5); } else if (s === 5) for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f0d58a' : '#b8923a'; c.fillRect(X, Y + i * 4, PX, 1.6); } else { for (let i = 0; i < 4; i++) { c.fillStyle = s === 3 ? '#3f2614' : '#5a361c'; c.fillRect(X, Y + i * 8, PX, 3.4); c.fillStyle = s === 3 ? '#7a5236' : '#a06c40'; c.fillRect(X, Y + i * 8 + 4, PX, 1.8); } if (s === 2) { c.fillStyle = '#ffe9a8'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) c.fillRect(X + 3 + j * 8, Y + i * 8 + 1, 2.4, 2.4); } } this.tex.needsUpdate = true; }
  grow(o) { const g = o.g * (1 - o.sq * .7), d = this.cs / 4, r = rng(o.n * 13 + 1); for (let k = 0; k < 4; k++) { const v = lerp(.82, 1.14, r()), a = r() * TAU; if (g < .02) S.setScalar(0); else S.set(Math.min(1, g * 1.6) * v, g * v, Math.min(1, g * 1.6) * v); this.m.setMatrixAt(o.n * 4 + k, M.compose(P.set(o.x + (k % 2 ? d : -d), this.y + .3, o.z + (k > 1 ? d : -d)), Q.setFromAxisAngle(UP, this.crop === 'sun' ? 0 : a), S)); } }
  has(s) { let n = 0; for (const o of this.C) if (o.s === s) n++; return n; }
  // how far we are: squares that already have (at least) this state
  part(ok) { let n = 0; for (const o of this.C) if (ok(o)) n++; return n / this.C.length; }
  to(o, s) { if (o.s === s) return; o.s = s; if (s === 4) o.up = 1; else if (s !== 3) o.up = 0; if (s === 5 || s < 2) { o.g = Math.min(o.g, .999); o.up = -1; } this.draw(o); this.busy.add(o); }
  all(s, g) { for (const o of this.C) { o.s = s; o.up = 0; o.g = g ?? (s === 4 ? 1 : 0); this.draw(o); this.grow(o); } this.m.instanceMatrix.needsUpdate = true; }
  // use a tool at a place. Returns how many squares changed
  use(tool, x, z, r) { const c = this.cs, i0 = Math.max(0, Math.floor((x - r - this.x) / c + this.nx / 2)), i1 = Math.min(this.nx - 1, Math.floor((x + r - this.x) / c + this.nx / 2)), j0 = Math.max(0, Math.floor((z - r - this.z) / c + this.nz / 2)), j1 = Math.min(this.nz - 1, Math.floor((z + r - this.z) / c + this.nz / 2)); let n = 0; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = this.C[j * this.nx + i]; if (Math.hypot(o.x - x, o.z - z) > r) continue; if (this.tool(tool, o)) { n++; this.on?.(tool, o); } } return n; }
  tool(t, o) { if (t === 'plow' && (o.s === 0 || o.s === 5)) this.to(o, 1); else if (t === 'sow' && o.s === 1) this.to(o, 2); else if (t === 'water' && o.s === 2) this.to(o, 3); else if (t === 'cut' && o.s === 4 && o.g > .7) this.to(o, 5); else return false; return true; }
  need(t) { return { plow: o => o.s === 0 || o.s === 5, sow: o => o.s === 1, water: o => o.s === 2, cut: o => o.s === 4 }[t]; }
  // the square to go to next: close by, and rather straight ahead
  next(t, p, h) { const ok = this.need(t); let b = null, d = 1e12; for (const o of this.C) if (ok(o)) { const dx = o.x - p.x, dz = o.z - p.z, l = Math.hypot(dx, dz), a = Math.abs(((Math.atan2(-dx, -dz) - h + 9.4248) % TAU) - Math.PI), k = l + a * 30; if (k < d) { d = k; b = o; } } return b; }
  inside(p, m = 0) { return Math.abs(p.x - this.x) < this.nx * this.cs / 2 + m && Math.abs(p.z - this.z) < this.nz * this.cs / 2 + m; }
  update(t, dt, pl) {
    const far = Math.hypot(pl.x - this.x, pl.z - this.z); this.m.visible = far < 2600; if (far > 3000) return; let ch = false;
    if (far < 260) for (const q of this.w.who || []) { const p = q.f?.pos; if (!p || !this.inside(p, 20) || p.y > this.y + 14) continue; for (const o of this.C) if (o.g > .1 && Math.abs(o.x - p.x) < this.cs * .8 && Math.abs(o.z - p.z) < this.cs * .8) { o.sq = 1; this.busy.add(o); } if (!this.lock) this.free(q); }
    for (const o of this.busy) { if (o.up > 0) o.g = Math.min(1, o.g + dt * (o.fast || .5)); else if (o.up < 0) { o.g = damp(o.g, 0, 14, dt); if (o.g < .02) { o.g = 0; o.up = 0; } } o.sq = Math.max(0, o.sq - dt * 1.4); this.grow(o); ch = true; if (o.sq <= 0 && (!o.up || o.g >= 1 && o.up > 0)) { o.up = 0; this.busy.delete(o); } }
    if (ch) this.m.instanceMatrix.needsUpdate = true; if (this.lock) return;
    if ((this.T += dt) > 1) { this.T = 0; const w = this.has(3) + this.has(2); if (w && w === this.C.length && (this.ripe = (this.ripe || 0) + 1) > 5) { this.ripe = 0; for (const o of this.C) { o.fast = .12 + Math.random() * .2; this.to(o, 4); } } if (far > 900 && this.has(4) < this.C.length) { this.rest = (this.rest || 0) + 1; if (this.rest > 30) { this.rest = 0; this.all(4); } } }
  }
  // without a quest the fields still work: the tractor plows and plants, the harvester cuts
  free(q) { const id = q.pl.def.id, p = q.f.pos; if (id === 'combine') this.use('cut', p.x - Math.sin(q.f.h) * 8, p.z - Math.cos(q.f.h) * 8, 15); else if (id === 'tractor') { if (this.mode === undefined || !this.C.some(this.need(this.mode))) this.mode = this.has(1) === this.C.length ? 'sow' : 'plow'; const x = p.x + Math.sin(q.f.h) * 12, z = p.z + Math.cos(q.f.h) * 12; this.use(this.mode, x, z, 14); } }
}
