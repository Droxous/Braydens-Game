// Friendly flight model: the plane levels itself, never stalls, never crashes, and helps you over hills.
import { THREE, clamp, lerp, damp, wrapAngle, smooth, TAU } from './util.js';
import { RADIUS } from './world/world.js';
const V = new THREE.Vector3();
export class Flight {
  constructor() { this.pos = new THREE.Vector3(); this.fwd = new THREE.Vector3(0, 0, -1); this.vel = new THREE.Vector3(); this.ev = () => { }; this.reset(); }
  reset() { this.h = 0; this.p = 0; this.r = 0; this.v = 0; this.state = 'air'; this.trick = null; this.cool = 0; this.spinT = 0; this.assist = 0; this.edge = 0; this.boostK = 0; this.vy = 0; this.path = null; this.turnV = 0; this.loops = 0; }
  setPlane(pl) { this.pl = pl; this.def = pl.def; this.size = pl.size; this.belly = -pl.belly; }
  onRunway(w) { const A = w.airport; this.reset(); this.state = 'ground'; const q = A.toWorld(0, A.L * .86); this.h = A.ry; this.pos.set(q[0], A.h + .5 + this.belly, q[1]); this.dirty(); }
  inAir(x, y, z, h) { this.reset(); this.pos.set(x, y, z); this.h = h; this.v = this.def.spd; this.dirty(); }
  dirty() { const p = this.pt(); this.fwd.set(-Math.sin(this.h) * Math.cos(p), Math.sin(p), -Math.cos(this.h) * Math.cos(p)); }
  pt() { return this.p + (this.trick?.k === 'loop' ? this.trick.a : 0); }
  overRunway(w, pad = 14) { const A = w.airport; if (!A) return false; const [x, z] = A.local(this.pos.x, this.pos.z); return Math.abs(x) < A.W / 2 + pad && Math.abs(z) < A.L + 20; }
  startTrick(x, y) { if (this.trick || this.state !== 'air') return false; if (this.want) { y = this.want === 'loop' ? 1 : 0; } if (y > .45) this.trick = { k: 'loop', a: 0, t: 0, T: clamp(this.size / 7, 1.9, 3.2) }; else { this.dir = x > .2 ? -1 : x < -.2 ? 1 : -(this.dir || 1); this.trick = { k: 'roll', a: 0, t: 0, T: .95, d: this.dir }; } this.loops++; return this.trick.k; }
  update(dt, I, w) {
    const D = this.def, S = this.pos; this.cool -= dt; this.boostK = damp(this.boostK, I.boost ? 1 : 0, 3.2, dt);
    if (this.state === 'ground') return this.ground(dt, I, w); if (this.state === 'auto') return this.auto(dt, w);
    const agile = D.turn * (this.agile || 1), hov = D.hover || D.dive, RAD = w.zone.radius || RADIUS; let tv = D.spd * (this.mul || 1) * (I.boost ? 1.95 : I.slow ? (hov ? 0 : .58) : 1); tv *= 1 - .22 * Math.sin(this.p); this.v = damp(this.v, tv, I.boost ? 1.5 : 1.1, dt);
    let tx = I.x, ty = I.y; const ground = w.ground(S.x, S.z);
    // map edge: turn for home
    const R = Math.hypot(S.x, S.z); if (R > RAD) { const home = Math.atan2(S.x, S.z), d = wrapAngle(home - this.h), k = smooth(RAD, RAD + 500, R); if (Math.abs(d) > .5) { tx = lerp(tx, clamp(-d * 2, -1, 1), k); if (!this.edge) { this.edge = 1; this.ev('edge'); } } } else if (R < RAD - 300) this.edge = 0;
    const slowTurn = lerp(1.25, 1, clamp(this.v / D.spd)); this.turnV = damp(this.turnV, tx * agile * slowTurn, 4.2, dt); this.h = wrapAngle(this.h - this.turnV * dt);
    this.r = damp(this.r, -tx * (hov ? .5 : 1.02) * lerp(.4, 1, clamp(this.v / D.spd * 1.4)), 4, dt);
    let tp = ty * (hov ? .5 : .78); const over = this.overRunway(w);
    if (!over || this.assist > 0) { const vh = Math.max(this.v, 30); let need = -9; for (const t of [.5, 1.1, 1.9, 3]) { const dd = vh * t, g = w.ground(S.x - Math.sin(this.h) * dd, S.z - Math.cos(this.h) * dd) + this.belly + 7 + this.size * .15; need = Math.max(need, Math.atan2(g - S.y, dd)); } if (need > tp - .02) { tp = Math.min(Math.max(tp, need + .04), 1.15); this.helping = true; } else this.helping = false; }
    if (this.assist > 0) { this.assist -= dt; tp = Math.max(tp, .24); }
    const lid = w.zone.top || (w.zone.space ? 2700 : 0), soft = w.zone.top ? 90 : 300; if (lid && S.y > lid - soft) { tp = Math.min(tp, (lid - S.y) / soft * .6); if (S.y > lid) S.y = lid; } if (S.y > 4150 && !lid && !this.spaced) { this.spaced = true; this.ev('space'); }
    this.p = damp(this.p, tp, hov ? 3.2 : 2.7, dt);
    if (this.trick) { const T = this.trick; T.t += dt; const u = clamp(T.t / T.T); if (T.k === 'loop') T.a = u * TAU; else T.a = (u * u * (3 - 2 * u)) * TAU * T.d; if (u >= 1) { const k = T.k; this.trick = null; this.ev('trick', k); } }
    this.dirty(); this.vy = damp(this.vy, hov ? ty * 34 * (1 - clamp(this.v / D.spd)) : 0, 3, dt); this.vel.copy(this.fwd).multiplyScalar(this.v); this.vel.y += this.vy; S.addScaledVector(this.vel, dt);
    // runway touch-down or a soft bounce
    const g2 = w.ground(S.x, S.z), fl = g2 + this.belly + (over ? .5 : 1); if (S.y < fl) {
      if (over && !this.trick && this.assist <= 0) { S.y = w.airport.h + .5 + this.belly; this.state = 'ground'; this.p = 0; this.ev('touch'); return; }
      S.y = fl; if (this.trick?.k === 'loop') this.trick = null; if (this.cool <= 0) { this.cool = .7; this.p = Math.max(this.p, .3); this.v *= .92; this.ev('bounce', g2 <= .05 && w.zone.water !== false ? 'water' : 'land'); }
    }
    const H = w.hit(S, this.size * .2); if (H) this.bonk(H, dt);
    if (this.spinT > 0) this.spinT -= dt;
  }
  bonk(H, dt) {
    const b = H.b, S = this.pos; if (b.y1 - S.y < 26 && b.y1 - S.y > -this.size) { S.y = Math.max(S.y, b.y1 + this.size * .1 + 1); this.p = Math.max(this.p, .42); if (this.cool <= 0) { this.cool = .8; this.ev('bonk'); } return; }
    const rx = b.hx + this.size * .2 - Math.abs(H.lx), rz = b.hz + this.size * .2 - Math.abs(H.lz); let nx = 0, nz = 0; if (rx < rz) nx = Math.sign(H.lx) || 1; else nz = Math.sign(H.lz) || 1; const wx = nx * b.c + nz * b.s, wz = -nx * b.s + nz * b.c, d = Math.min(rx, rz) + .5; S.x += wx * d; S.z += wz * d;
    const f = this.fwd, dot = f.x * wx + f.z * wz; if (dot < 0) { const ax = f.x - 2 * dot * wx, az = f.z - 2 * dot * wz; this.h = Math.atan2(-ax, -az); } this.p = Math.max(this.p, .3); if (this.cool <= 0) { this.cool = .8; this.spinT = .8; this.v *= .8; this.ev('bonk'); }
  }
  ground(dt, I, w) {
    const D = this.def, A = w.airport, S = this.pos, go = I.boost || I.go || I.y > .6; const [lx, lz] = A.local(S.x, S.z); this.v = go ? Math.min(this.v + (D.hover ? 26 : 23) * dt, D.spd) : Math.max(this.v - (this.v > 30 ? 26 : 13) * dt, 0);
    const al = Math.abs(wrapAngle(this.h - A.ry)) < Math.PI / 2 ? A.ry : A.ry + Math.PI, off = lx * (al === A.ry ? 1 : -1); this.h = wrapAngle(this.h + wrapAngle(al + clamp(off * .012, -.2, .2) - this.h) * clamp(dt * 2.4) - I.x * dt * .25 * clamp(this.v / 20)); this.r = damp(this.r, 0, 6, dt); this.p = damp(this.p, 0, 5, dt); this.trick = null;
    this.dirty(); this.vel.copy(this.fwd).multiplyScalar(this.v); S.addScaledVector(this.vel, dt); S.y = A.h + .5 + this.belly;
    const past = Math.abs(lz) > A.L - 60 && lz * (al === A.ry ? -1 : 1) > 0; if ((go && this.v > D.spd * (D.hover ? .3 : .74)) || (past && this.v > 12)) { this.state = 'air'; this.assist = 2.6; this.v = Math.max(this.v, D.spd * .7); this.ev('takeoff'); } else if (past && !go) this.v = Math.max(0, this.v - 60 * dt); if (this.v < .3 && !go && !this.stopped) { this.stopped = true; this.ev('stopped'); } if (this.v > 5) this.stopped = false;
  }
  // magic landing: a smooth curve to the runway
  startLanding(w) {
    const A = w.airport, S = this.pos.clone(); let best; for (const s of [1, -1]) { const F = A.toWorld(0, s * (A.L + 1500)), d = Math.hypot(F[0] - S.x, F[1] - S.z), hd = A.ry + (s < 0 ? Math.PI : 0), al = Math.abs(wrapAngle(this.h - hd)); const c = d + al * 700; if (!best || c < best.c) best = { s, F, c, d, hd }; }
    const T = A.toWorld(0, best.s * A.L * .72), P0 = S, D0 = this.fwd.clone().setY(clamp(this.fwd.y, -.2, .2)).normalize(), dir = new THREE.Vector3(-Math.sin(best.hd), 0, -Math.cos(best.hd)), P3 = new THREE.Vector3(best.F[0], A.h + 190, best.F[1]), k = clamp(best.d * .5, 500, 2600);
    const c = new THREE.CubicBezierCurve3(P0, P0.clone().addScaledVector(D0, k), P3.clone().addScaledVector(dir, -k * .9), P3), pts = c.getPoints(150); pts.push(...[.25, .5, .75].map(t => new THREE.Vector3().lerpVectors(P3, new THREE.Vector3(T[0], 0, T[1]), t).setY(lerp(A.h + 190, A.h + .5 + this.belly, Math.pow(t, .92)))), new THREE.Vector3(T[0], A.h + .5 + this.belly, T[1]));
    const n = pts.length, Y = pts.map((p, i) => i < 146 ? Math.max(p.y, w.ground(p.x, p.z) + 50 + this.size) : p.y); Y[0] = P0.y; for (let q = 0; q < 30; q++) for (let i = 1; i < n - 4; i++) Y[i] = Math.max((Y[i - 1] + Y[i] + Y[i + 1]) / 3, i < 140 ? w.ground(pts[i].x, pts[i].z) + 40 : 0); pts.forEach((p, i) => p.y = Y[i]); const cr = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); cr.arcLengthDivisions = 600; this.path = { c: cr, len: cr.getLength(), s: 0, hd: best.hd }; this.state = 'auto'; this.trick = null; this.ev('autoland');
  }
  cancelLanding() { if (this.state === 'auto') { this.state = 'air'; this.path = null; this.assist = .5; } }
  auto(dt, w) {
    const Q = this.path, left = Q.len - Q.s, tv = Math.min(this.def.spd * 1.7, Math.max(this.def.spd * .72, left * .16)); this.v = damp(this.v, tv, 1.2, dt); Q.s += this.v * dt; const u = clamp(Q.s / Q.len); Q.c.getPointAt(u, this.pos); const t = Q.c.getTangentAt(Math.min(u, .9995), V), h = Math.atan2(-t.x, -t.z), dh = wrapAngle(h - this.h); this.h = wrapAngle(this.h + dh * clamp(dt * 8)); this.r = damp(this.r, clamp(dh / Math.max(dt, .001) * .9, -.8, .8), 2.4, dt); this.p = damp(this.p, Math.asin(clamp(t.y, -1, 1)) + (left < 260 ? .13 * (1 - left / 260) + .05 : 0), 4, dt); this.dirty();
    if (u >= 1) { this.state = 'ground'; this.path = null; this.h = Q.hd; this.pos.y = w.airport.h + .5 + this.belly; this.ev('touch', 'auto'); }
  }
}
