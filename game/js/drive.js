// Cars and boats. Point the stick where you want to go. No crashes: walls are soft, cars float, boats roll on land.
import { THREE, clamp, lerp, damp, wrapAngle, smooth, TAU } from './util.js';
import { sfx } from './audio.js';
export const EDGE = 6450;
export class Drive {
  constructor() { this.pos = new THREE.Vector3(); this.fwd = new THREE.Vector3(0, 0, -1); this.vel = new THREE.Vector3(); this.ev = () => { }; this.t = 0; this.reset(); }
  reset() { this.h = this.p = this.r = this.v = this.vy = this.slip = this.turnV = this.boostK = 0; this.state = 'drive'; this.trick = this.ring = this.path = null; this.guide = false; this.jT = this.wayT = this.away = this.jx = this.jz = 0; this.jW = null; this.way = 1; this.cool = this.spinT = this.brake = this.edge = this.hold = this.airT = this.sq = this.sqv = this.steer = 0; this.air = false; this.wet = false; this.ri = -1; this.rT = this.padT = 0; this.onRoad = false; }
  setPlane(pl) { this.pl = pl; this.def = pl.def; this.size = pl.size; this.belly = -pl.belly; this.boat = pl.def.kind === 'boat'; }
  route(w) { if (w.track?.on && w.track.R && !this.boat) return w.track.R; const R = w.terrain.routes; return R[this.boat && R.boat ? 'boat' : 'car']; }
  // stand on the road (or the water) at a distance along the route
  place(w, s = 0, side = 0) { const R = this.route(w), q = R.pos(s, side); this.reset(); this.pos.set(q.x, 0, q.z); this.h = q.h; this.settle(w); }
  // land gently at a spot, wherever the last vehicle was
  drop(w, x, z, h, up = 16) { this.reset(); this.pos.set(x, 1e5, z); this.h = h; this.settle(w); this.pos.y += up; this.air = up > 0; }
  settle(w) { const S = this.pos; S.y = 1e5; this.wet = w.wet(S.x, S.z); S.y = this.rest(w).y; this.dirty(); }
  dirty() { this.fwd.set(-Math.sin(this.h) * Math.cos(this.p), Math.sin(this.p), -Math.cos(this.h) * Math.cos(this.p)); }
  pt() { return this.p + (this.trick?.k === 'loop' ? this.trick.a : 0) + (this.ring ? this.ring.a : 0); }
  wave(x, z) { return (.42 * Math.sin(x / 23 + this.t * 1.3) + .34 * Math.sin(z / 29 - this.t * 1.1)) * (this.sea || 1); }
  // where the wheels or the hull would sit right here
  rest(w) {
    const S = this.pos, a = this.size * .3, b = this.size * .17, s = Math.sin(this.h), c = Math.cos(this.h), at = (f, r) => { const x = S.x - s * f + c * r, z = S.z - c * f - s * r; return this.wet ? Math.max(w.floor(x, z, S.y), this.wave(x, z)) : w.floor(x, z, S.y); };
    const F = at(a, 0), B = at(-a, 0), R = at(0, b), L = at(0, -b), m = at(0, 0), sit = this.wet ? (this.boat ? -this.pl.draft : -this.size * .05) : this.boat ? this.pl.wheelH : 0;
    return { y: Math.max(m, (F + B) / 2, (R + L) / 2) + this.belly + sit, p: Math.atan2(F - B, 2 * a), r: Math.atan2(R - L, 2 * b) };
  }
  startTrick(x, y) {
    if (this.trick || this.ring || this.hold > 0) return false; if (this.def.dive && this.wet && !this.air) { this.trick = { k: 'dive', a: 0, t: 0, T: 2.7 }; return 'dive'; }
    const k = Math.abs(y) > .55 && Math.abs(y) > Math.abs(x) ? 'loop' : Math.abs(x) > .35 ? 'roll' : this.def.leap ? 'loop' : 'spin'; if (!this.air) { this.vy = this.def.leap ? 31 : 24; this.air = true; this.airT = 0; this.pos.y += .4; } this.dir = -(this.dir || 1); this.trick = { k, a: 0, t: 0, T: this.low ? 1.5 : this.def.leap ? 1.3 : 1.02, d: k === 'loop' ? (y > 0 || this.def.leap && y > -.3 ? -1 : 1) : k === 'roll' ? (x > 0 ? -1 : 1) : this.dir }; return k;
  }
  update(dt, I, w) {
    const D = this.def, S = this.pos, boat = this.boat; this.t += dt; this.cool -= dt; this.low = !!(w.zone.space || w.zone.low); let x = I.x, y = I.y, turbo = I.boost || this.padT > 0, slow = I.slow; this.padT -= dt; if (this.hold > 0) { this.hold -= dt; x = y = 0; turbo = slow = false; } const stop = this.brake > 0; if (stop) { this.brake -= dt; y = 0; turbo = slow = false; } this.boostK = damp(this.boostK, turbo && this.v > 3 ? 1 : 0, 3.6, dt); if (this.ring) return this.loop(dt);
    const wet = w.wet(S.x, S.z); if (wet !== this.wet) { this.wet = wet; this.ev('surface', wet); } const home = wet === boat || !!D.amphi;
    // go, stop, back up
    const m = Math.hypot(x, y), back = slow || (y < -.45 && -y > Math.abs(x)), go = stop ? 0 : turbo ? 1 : back ? 0 : clamp((m - .12) / .55), sl = clamp(Math.sin(this.p) * 1.5, -.5, .5); let top = D.spd * (this.mul || 1) * (home ? 1 : boat ? .62 : .66) * (turbo ? 1.72 : 1) * (1 - sl * .55); if (!boat && !wet && !this.onRoad && !D.rough) top *= .84;
    const cap = this.cap; if (stop) this.v = damp(this.v, 0, 4.2, dt); else if (back) this.v = this.v > 2 ? Math.max(0, this.v - 62 * dt) : damp(this.v, -D.spd * .3, 1.6, dt); else if (cap && this.v > cap && !this.air) this.v = damp(this.v, cap, 5, dt); else { const tv = Math.min(go * top, cap || 1e9); this.v = damp(this.v, tv, this.air ? .25 : tv > this.v ? (turbo ? 1.7 : 1.25) * (D.acc || 1) : go ? 1.3 : boat ? .5 : .75, dt); if (!go && Math.abs(this.v) < .6) this.v = 0; }
    // steer, with a helping hand that keeps you on the road
    let tx = Math.sign(x) * Math.pow(Math.abs(x), 1.2); const sp = Math.abs(this.v), R = this.route(w); this.rT -= dt; if (this.ri < 0 || this.rT < 0 || R !== this.R0) { this.rT = 1.4; this.R0 = R; this.ri = R.k ? R.nearH(S.x, S.z, this.h) : R.near(S.x, S.z).i; } const n = R.near(S.x, S.z, this.ri, 14); this.ri = n.i; this.along = n; this.onRoad = !boat && n.d < R.w + 2; this.cap = 0; const G1 = this.guide, lane = G1 ? 1500 : (boat ? 60 : R.w + (R.k ? 44 : 12)) + (this.air ? 30 : 0); let help = false;
    if (n.d < lane && !back && sp > 6 && (home || G1)) { const fw = G1 ? G1 === -1 ? -1 : 1 : Math.abs(wrapAngle(this.h - n.p.h)) < Math.PI / 2 ? 1 : -1, q = R.pos(n.s + fw * (R.k ? 12 + sp * .4 : 16 + sp * .62 + (n.d > R.w ? n.d * .4 : 0)), clamp(n.side, -R.w * (R.k ? .42 : .62), R.w * (R.k ? .42 : .62))), e = wrapAngle(Math.atan2(S.x - q.x, S.z - q.z) - this.h); if (Math.abs(e) < (G1 ? 4 : R.k ? 1.9 : 1.15)) { help = true; if (R.k) this.cap = R.cap(n.i, fw, D.turn); tx = clamp(tx + clamp(-e * 2.6, -1, 1) * clamp(1 - Math.abs(x) * 1.5) * .95, -1, 1); } }
    // pushing against a wall and getting nowhere: turn along it, always the same way round, until there is a way past
    this.jT += dt; this.wayT -= dt; if (this.away > 0) { this.away -= dt; tx = 0; if (!back) this.h = wrapAngle(this.h + wrapAngle(this.awayH - this.h) * clamp(dt * 5)); } else if (this.jT > 2) { if (this.jW && go && !this.trick && Math.hypot(S.x - this.jx, S.z - this.jz) < 9) { const [wx, wz] = this.jW, q = R.pos(n.s, 0); if (this.wayT < 0) this.way = (q.x - S.x) * -wz + (q.z - S.z) * wx < 0 ? -1 : 1; this.wayT = 9; this.away = 1.5; this.awayH = Math.atan2(wz * this.way - wx * .2, -wx * this.way - wz * .2); } this.jT = 0; this.jW = null; this.jx = S.x; this.jz = S.z; }
    const far = Math.hypot(S.x, S.z); if (far > EDGE - 260) { const e = wrapAngle(Math.atan2(S.x, S.z) - this.h), k = smooth(EDGE - 260, EDGE, far); if (Math.abs(e) > .4) { tx = lerp(tx, clamp(-e * 2.4, -1, 1), k); if (!this.edge && k > .3) { this.edge = 1; this.ev('edge'); } } if (far > EDGE + 200) { S.x *= (EDGE + 200) / far; S.z *= (EDGE + 200) / far; } } else if (far < EDGE - 700) this.edge = 0;
    const tr = D.turn * (this.agile || 1) * clamp(sp / 13) * lerp(1, .6, clamp((sp - D.spd * .7) / D.spd)) * (this.air ? help ? .85 : .35 : 1); this.steer = damp(this.steer, tx, 9, dt); this.turnV = damp(this.turnV, tx * tr, boat ? 3.4 : 7, dt); const dh = this.turnV * dt * (this.v < 0 ? -1 : 1); this.h = wrapAngle(this.h - dh); this.slip = clamp((this.slip + dh) * Math.exp(-(boat || wet ? 2.7 : (turbo ? 5 : 9) * (this.grip ?? 1)) * dt), -.7, .7);
    const mh = this.h + this.slip, vx = -Math.sin(mh) * this.v, vz = -Math.cos(mh) * this.v, pz = S.z, px = S.x; S.x += vx * dt; S.z += vz * dt;
    // up and down: ride the ground, fly off ramps
    if (w.jelly && !this.boat) for (const o of w.jelly) if (!(this.jt > this.t) && Math.hypot(o.x - S.x, o.z - S.z) < o.r + 3 && S.y < o.y + o.h + 6) { this.jt = this.t + .5; this.air = true; this.airT = 0; this.vy = 25 + o.r * .3; S.y += .5; o.v = -5.5; sfx.boing(); }
    const g = this.rest(w), G = this.low ? 13 : 40; if (!this.air) { const need = (g.y - S.y) / dt; if (this.vy - G * dt > need + (this.low ? 5 : 9) && sp > 16) { this.air = true; this.airT = 0; this.vy = Math.min(this.vy, this.low ? 22 : 40); } else { S.y = g.y; this.vy = damp(this.vy, clamp(need, -60, 60), 16, dt); } }
    if (this.air) { this.airT += dt; this.vy -= G * dt; S.y += this.vy * dt; if (S.y <= g.y) { const hit = -this.vy; S.y = g.y; this.air = false; this.vy = 0; this.sqv = -clamp(hit * .12, 0, 5); this.ev('land', this.airT, hit); } }
    this.sqv += (-this.sq * 190 - this.sqv * 13) * dt; this.sq = clamp(this.sq + this.sqv * dt, -.22, .22);
    const k = sp / D.spd, lift = this.wet && !this.air ? .025 * k + .075 * this.boostK : 0; this.p = damp(this.p, this.air ? clamp(this.vy / Math.max(sp, 40) * .55, -.5, .5) : g.p + lift, this.air ? 2.6 : 9, dt); this.r = damp(this.r, this.air ? 0 : g.r + this.steer * k * (boat ? -.3 : .085), this.air ? 3 : 8, dt);
    if (this.trick) { const T = this.trick; T.t += dt; const u = clamp(T.t / T.T); T.a = T.k === 'dive' ? u : (u * u * (3 - 2 * u)) * TAU * T.d; if (u >= 1) { const q = T.k; this.trick = null; this.ev('trick', q); } }
    // loop-the-loop
    for (const L of w.loops) { const q = (X, Z) => { const dx = X - L.x, dz = Z - L.z; return [dx * L.c - dz * L.s, dx * L.s + dz * L.c]; }, [ax, az] = q(px, pz), [, bz] = q(S.x, S.z); if (Math.abs(ax) < L.w && az * bz <= 0 && az !== bz && !this.air && Math.abs(az - bz) < 20) { const d = az > bz ? 1 : -1, e = wrapAngle(this.h - (L.ry + (d < 0 ? Math.PI : 0))); if (Math.abs(e) < .7 && this.v > 8) { this.ring = { L, d, a: 0, x: ax }; this.trick = null; this.ev('ring'); return; } } }
    const H = w.hit(S, this.size * .19); if (H) this.bump(H, dt); if (this.spinT > 0) this.spinT -= dt;
    this.dirty(); this.vel.set(vx, this.vy, vz);
  }
  loop(dt) { const { L, d } = this.ring, R = L.R - this.belly; this.v = damp(this.v, Math.max(this.v, 66), 3, dt); this.ring.a += this.v / L.R * dt; const a = this.ring.a, h = L.ry + (d < 0 ? Math.PI : 0), f = Math.sin(a) * R, sd = lerp(this.ring.x, lerp(-L.off, L.off, clamp(a / TAU)) * d, smooth(0, .7, a)), S = this.pos; this.h = wrapAngle(this.h + wrapAngle(h - this.h) * clamp(dt * 9)); S.x = L.x - Math.sin(h) * f + L.c * sd; S.z = L.z - Math.cos(h) * f - L.s * sd; S.y = L.y + L.R - Math.cos(a) * R; this.vel.set(-Math.sin(h) * this.v * Math.cos(a), Math.sin(a) * this.v, -Math.cos(h) * this.v * Math.cos(a)); this.r = damp(this.r, 0, 6, dt); this.p = damp(this.p, 0, 6, dt); this.dirty(); if (a >= TAU) { this.ring = null; this.vy = 0; S.x -= Math.sin(h) * 2; S.z -= Math.cos(h) * 2; this.ev('bigloop'); } }
  // slide along walls, spring back from a head-on bump
  bump(H, dt) {
    const b = H.b, S = this.pos, e = this.size * .19, rx = b.hx + e - Math.abs(H.lx), rz = b.hz + e - Math.abs(H.lz); let nx = 0, nz = 0; if (rx < rz) nx = Math.sign(H.lx) || 1; else nz = Math.sign(H.lz) || 1; const wx = nx * b.c + nz * b.s, wz = -nx * b.s + nz * b.c, d = Math.min(rx, rz) + .05; S.x += wx * d; S.z += wz * d;
    const s = Math.sign(this.v) || 1, fx = -Math.sin(this.h) * s, fz = -Math.cos(this.h) * s, dot = fx * wx + fz * wz; if (dot >= 0) return; this.jW = [wx, wz]; if (dot < -.8 && Math.abs(this.v) > 9) { const v = Math.abs(this.v); this.v *= -.32; if (this.cool <= 0) { this.cool = .6; this.spinT = .5; this.ev('bonk', v); } return; }
    const tx = fx - dot * wx, tz = fz - dot * wz, th = Math.atan2(-tx * s, -tz * s); this.h = wrapAngle(this.h + wrapAngle(th - this.h) * clamp(dt * 9)); this.slip = 0; this.v *= 1 - .5 * dt; if (this.cool <= 0 && dot < -.45 && Math.abs(this.v) > 20) { this.cool = .9; this.ev('bonk', 14); }
  }
}
// wheels, floats, pop-out wheels, squash and blinking lights
export function poseRide(p, f, dt, t, siren = 0) {
  const roll = f.v * dt / p.scale; for (const w of p.wheels) { w.a.rotation.x -= roll / w.r; } p.st = damp(p.st || 0, f.steer * .5, 12, dt || 1); for (const w of p.steers) w.g.rotation.y = -p.st;
  const out = f.boat ? !f.wet : f.wet; p.exK = damp(p.exK || 0, out ? 1 : 0, 9, dt || 1); p.extra.visible = p.exK > .03; p.extra.scale.set(p.exK, p.exK, 1); if (p.lw && p.extra.visible) for (const w of p.lw) w.a.rotation.x -= roll / w.r;
  p.group.scale.set(1 - f.sq * .4, 1 + f.sq, 1 - f.sq * .4); if (p.siren) p.siren.forEach((m, i) => { m.material.emissiveIntensity = siren > 0 ? (Math.floor(t * 7) % 2 === i ? 3.2 : .1) : .25; }); p.tick?.(t);
}
