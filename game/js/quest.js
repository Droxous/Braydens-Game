// Adventures: a quest is a list of small steps (go there, collect these, talk, dock, land...) that plays like a job.
import { THREE, Kit, clamp, lerp, damp, wrapAngle, glowSprite, TAU, disposeTree } from './util.js';
import { sfx, say } from './audio.js';
import { marker, wave } from './jobkit.js';
import { starKit, starMat, ringGeo, ringMat } from './missions.js';
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Z1 = new THREE.Vector3(0, 0, 1);
const val = (v, q) => typeof v === 'function' ? v(q) : v;
export const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

export class Quest {
  constructor(ms, d) { this.ms = ms; this.d = d; this.w = ms.w; this.fx = ms.fx; this.ui = ms.ui; this.c = ms.ctx; this.g = new THREE.Group(); ms.g.add(this.g); this.s = { t: d.t, go: d.go || '', ico: d.ico || 'star' }; this.rk = { i: 0 }; this.t = 0; this.i = -1; this.done = 0; this.todo = []; this.solids = []; this.anims = []; this.got = this.miss = 0; this.quest = true; this.now = 0; d.setup?.(this); }
  get f() { return this.ms.f; } get pl() { return this.ms.pl(); } get gnd() { return this.ms.gnd; } get landing() { return !!this.step?.landing; }
  add(o) { this.g.add(o); return o; }
  // put a kit or a model somewhere
  put(o, x, y, z, ry = 0, s = 1) { const m = o instanceof Kit ? o.mesh() : o; m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(s); this.g.add(m); return m; }
  anim(fn) { this.anims.push(fn); return fn; }
  later(t, fn) { this.todo.push([t, fn]); }
  party(p, n = 1) { for (let i = 0; i < n; i++) this.later(i * .22, () => { this.fx.confetti(V.copy(p || this.f.pos).setY((p || this.f.pos).y + 10), 60, 40); sfx.star(i); }); }
  give(n = 1) { this.ms.award(n); }
  next() {
    const o = this.step; if (o) { o.stop?.(this); if (o.done !== 0) sfx.find(); } this.i++; let s = this.d.steps[this.i]; if (typeof s === 'function') s = s(this); this.step = s; if (s === undefined) return this.finish(); if (!s) return this.next();
    s.start?.(this); const t = val(s.say, this), h = val(s.tip, this); if (s.toast) this.ui.toast(...[val(s.toast, this)].flat()); if (h) { this.ui.hint(h, !t); this.hintT = s.tipT || 5; } if (t) say(t, true); if (s.act !== undefined || this.s.act) this.s.act = s.act;
  }
  finish() {
    if (this.gone || this.done) return; this.done = 1; const d = this.d, n = clamp(Math.round(val(d.stars, this) ?? 3), 1, 3); this.release(); this.ms.finish(n, val(d.win, this) || 'You did it!', val(d.sub, this) || ''); d.after?.(this, n);
  }
  // hand the controls back after a scripted scene
  release() { const f = this.f; if (f.state !== 'script') return; if (f.walk) { const p = this.d.back?.(this) || f.pos; f.put(this.w, p.x, p.y + 1, p.z, f.h); return this.c.snap(); } if (this.gnd) { const R = f.route(this.w), p = R.pos(R.near(f.pos.x, f.pos.z).s, 0); f.drop(this.w, p.x, p.z, p.h, 14); return this.c.snap(); } const y = this.w.zone.void ? f.pos.y : Math.max(f.pos.y, this.w.ground(f.pos.x, f.pos.z) + 70), h = f.h; f.inAir(f.pos.x, y, f.pos.z, h); this.c.snap(); }
  update(dt, t) {
    this.now = t; for (const a of this.anims) a(t, dt, this); for (let i = this.todo.length - 1; i >= 0; i--) if ((this.todo[i][0] -= dt) <= 0) this.todo.splice(i, 1)[0][1](); if (this.after && (this.after -= dt) <= 0) return this.dispose(); if (this.done) return;
    if (this.i < 0) this.next(); this.t += dt; if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.ui.hint(''); const s = this.step; if (s && s.update?.(this, dt, t) && s === this.step && !this.done) this.next();
  }
  info() { const s = this.step || {}; return { ico: s.ico || this.s.ico, text: (typeof s.text === 'function' ? s.text(this) : s.text) || this.s.t, time: s.timer ? this.t : 0 }; }
  goal() { return this.done ? null : this.step?.goal?.(this) || null; }
  marks() { const L = this.step?.marks?.(this) || [], g = this.goal(); if (g) L.push([g.x, g.z, 11, '#ff5648']); return L; }
  help(I) { const s = this.step; if (this.w.zone.under) { const g = this.goal(); this.f.mul = g && g.distanceTo(this.f.pos) > 420 ? 1.6 : 1; } if (!s || s.help === false) return; if (s.help) return s.help(this, I); if (!this.gnd && s.goal) aimHelp(this, I, .4); }
  hit() { }
  shot(o) { this.step?.shot?.(this, o); } // a photo was taken
  fire(kind) { const s = this.step; return s?.fire ? s.fire(this, kind) !== false : false; }
  end(fast) { if (this.gone) return; this.d.end?.(this); const s = this.step; if (!this.done) s?.stop?.(this); this.f.guide = false; this.f.mul = 1; this.ui.hint(''); this.ui.talk(null); this.ui.ask(null); if (!this.done) this.release(); if (fast) this.dispose(); else { this.after = 9; this.step = null; } }
  dispose() { if (this.gone) return; this.gone = true; this.d.dispose?.(this); for (const b of this.solids) b.y1 = -1e6; this.ms.g.remove(this.g); disposeTree(this.g); if (this.ms.old === this) this.ms.old = null; if (this.ms.job === this) this.ms.job = null; }
  solid(...a) { const b = this.w.solid(...a); this.solids.push(b); return b; }
  // good places: along the road for wheels and boats, along the scenic path for wings
  spot(k, side = 0, up) { const w = this.w; if (this.gnd) { const R = this.f.route(w), q = R.pos(R.near(this.f.pos.x, this.f.pos.z).s + k * 100, side * R.w); return v3(q.x, w.floor(q.x, q.z) + (up ?? 5), q.z); } const P = w.zone.path, i = Math.floor(k), a = P[i % P.length], b = P[(i + 1) % P.length], u = k - i, x = lerp(a[0], b[0], u), z = lerp(a[1], b[1], u); return v3(x + side * 60, w.ground(x, z) + lerp(a[2], b[2], u) + (up || 0), z); }
}
// gentle steering towards the goal, so that nobody gets lost
export function aimHelp(q, I, k = .4) { const g = q.goal(), f = q.f; if (!g || f.trick || f.state !== 'air') return; const d = V.copy(g).sub(f.pos), l = d.length(), b = wrapAngle(Math.atan2(-d.x, -d.z) - f.h), e = Math.atan2(d.y, Math.hypot(d.x, d.z)); if (l < 1100 && Math.abs(b) < .9) { I.x = clamp(I.x + clamp(-b * 2.2, -1, 1) * k * (1 - Math.abs(I.x)), -1, 1); I.y = clamp(I.y + clamp((e - f.p) * 2.2, -1, 1) * k * (1 - Math.abs(I.y)), -1, 1); } }

/* ---------- things to fly to ---------- */
// a glowing cage of rings that can float anywhere
export function beacon(col, R = 30) { const g = new THREE.Group(), mt = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .85, fog: false }); g.r = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.TorusGeometry(R * (1 - i * .16), R * .035, 8, 40), mt); g.add(m); return m; }); const s = glowSprite(col, R * 3.2, .5); g.add(s); g.spin = t => { g.r[0].rotation.set(t, t * .7, 0); g.r[1].rotation.set(0, -t * .9, t * .6); g.r[2].rotation.set(t * .5, 0, -t); s.material.opacity = .35 + Math.sin(t * 4) * .15; }; g.spin(0); return g; }
const float = q => q.w.zone.void || q.w.zone.under;

/* ---------- the steps ---------- */
export const S = {
  wait: (T, o = {}) => ({ ...o, done: 0, start(q) { this.T = T; o.start?.call(this, q); }, update(q, dt) { o.tick?.call(this, q, dt, 1 - this.T / T); return (this.T -= dt) <= 0; } }),
  run: fn => ({ done: 0, start: fn, update: () => true }),
  // go to a place. at = [x, z] or a function
  goto: (at, o = {}) => ({ ico: 'point', ...o, start(q) { const a = val(at, q), x = a.x ?? a[0], z = a.z ?? a[1], w = q.w, y = a.y ?? o.y ?? w.ground(x, z) + (o.up ?? (q.gnd ? 4 : float(q) ? 60 : 70)); this.p = v3(x, y, z); this.R = o.r || (q.gnd ? 40 : float(q) ? 95 : 150); if (o.mark !== false) { if (q.gnd || !float(q)) { this.m = marker(o.col || '#ffe14a', o.mr || (q.gnd ? 13 : 34), q.gnd ? 240 : 560); this.m.position.set(x, w.zone.water === false ? w.h(x, z) : w.ground(x, z), z); } else { this.m = beacon(o.col || '#ffe14a', 42); this.m.position.copy(this.p); } q.add(this.m); } o.start?.call(this, q); },
    goal() { return this.p; }, update(q, dt, t) { this.m?.spin?.(t); o.tick?.call(this, q, dt, t); const P = q.f.pos, p = this.p; if (o.follow) { const a = o.follow(q); p.copy(a); this.m?.position.copy(a); } return Math.hypot(p.x - P.x, p.z - P.z) < this.R && (!float(q) || Math.abs(P.y - p.y) < this.R * 1.2) && (!o.slow || Math.abs(q.f.v) < o.slow); }, stop(q) { if (this.m) q.g.remove(this.m); if (!o.quiet) { q.fx.confetti(V.copy(q.f.pos).setY(q.f.pos.y + 8), 36, 30); q.give(1); } o.stop?.call(this, q); } }),
  // pick up a number of things. at: list of places (or a function giving it), make(i): the model
  collect: (at, make, o = {}) => ({ ico: 'star', ...o, start(q) { const L = val(at, q); this.n = 0; this.L = L.map((p, i) => { const m = make(i), y = p[1]; m.position.set(p[0], y, p[2]); m.scale.multiplyScalar(o.size || 1); q.add(m); let b; if (o.glow !== false) { b = glowSprite(o.glow || '#ffe27a', (o.r || (q.gnd ? 8 : 30)) * 2.4, .42); m.add(b); b.scale.divideScalar(m.scale.x); } return { m, p: v3(p[0], y, p[2]), y, i, on: true }; }); o.start?.call(this, q); },
    text(q) { if (o.text) return val(o.text, q); return `${val(o.word, q) ? val(o.word, q) + ' ' : ''}${this.n || 0} / ${this.L?.length || 0}`; }, goal(q) { let b, d = 1e12; for (const a of this.L) if (a.on) { const k = a.p.distanceToSquared(q.f.pos); if (k < d) { d = k; b = a.p; } } return b; }, marks() { return this.L.filter(a => a.on).map(a => [a.p.x, a.p.z, 7, o.dot || '#ffd12e']); },
    update(q, dt, t) { const P = q.f.pos, R = (o.r || (q.gnd ? 8 : 30)) + q.pl.size * .4; for (const a of this.L) { if (!a.on) continue; a.m.position.y = a.y + Math.sin(t * 2 + a.i) * (q.gnd ? .6 : 3); if (!o.still) a.m.rotation.y = t * 1.4 + a.i; o.each?.call(this, q, a, dt, t); const d = a.p.distanceTo(P); if (d < R) { a.on = false; q.g.remove(a.m); this.n++; q.got++; sfx.star(this.n); q.fx.sparkle(a.p, o.dot || '#ffe27a', 26, 40); q.fx.confetti(a.p, 26, 28); q.give(o.pay ?? 1); o.got?.call(this, q, a, this.n); const left = this.L.length - this.n; if (left === 1 && this.L.length > 3) say('Only one more!'); } else if (d < R * 2.1 && !o.fixed) { a.p.lerp(P, clamp(dt * 3)); a.m.position.x = a.p.x; a.m.position.z = a.p.z; a.y = a.p.y; } } o.tick?.call(this, q, dt, t); return this.n >= this.L.length; }, stop(q) { for (const a of this.L) q.g.remove(a.m); o.stop?.call(this, q); } }),
  // fly through rings, in order
  rings: (at, o = {}) => ({ ico: 'ring', ...o, start(q) { const P = val(at, q), gm = ringGeo(.085); this.k = 0; this.L = P.map((p, i) => { const R = o.R || 44, m = new THREE.Mesh(gm, ringMat()), a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], n = v3(b.x - a.x, (b.y - a.y) * .35, b.z - a.z).normalize(); m.position.copy(p); m.scale.setScalar(R); m.quaternion.setFromUnitVectors(Z1, n); q.add(m); return { p, m, n, R, side: 0 }; }); o.start?.call(this, q); }, text(q) { if (o.text) return val(o.text, q); return `${val(o.word) || 'Rings'} ${this.k} / ${this.L.length}`; }, goal() { return this.L[this.k]?.p; },
    help(q, I) { aimHelp(q, I, .5); }, update(q, dt, t) { const P = q.f.pos, r = this.L[this.k]; if (!r) return true; o.tick?.call(this, q, dt, t); this.L.forEach((a, i) => { const nx = i === this.k; a.m.visible = i >= this.k && i < this.k + 5; a.m.material.emissiveIntensity = nx ? .85 + Math.sin(t * 6) * .3 : .25; a.m.scale.setScalar(a.R * (nx ? 1 + Math.sin(t * 5) * .04 : 1)); }); const big = 1 + q.ms.pull * 1.4, d = V.copy(P).sub(r.p), s = d.dot(r.n), l = Math.sqrt(Math.max(0, d.lengthSq() - s * s)), hit = l < r.R * big + q.pl.size * .35 && r.side && Math.sign(s) !== Math.sign(r.side) && Math.abs(s) < 70 || d.length() < r.R * .6 * big; r.side = s; if (!hit) return; q.ms.orb = 0; r.m.visible = false; this.k++; q.got++; sfx.ring(this.k); q.fx.confetti(r.p, 40, 40); q.fx.sparkle(r.p, '#ffd23c', 36, 60); q.give(1); q.f.v *= 1.1; o.got?.call(this, q, this.k); return this.k >= this.L.length; }, stop(q) { this.L.forEach(a => q.g.remove(a.m)); o.stop?.call(this, q); } }),
  // press the yellow button
  tap: (o = {}) => ({ act: 'star', ...o, start(q) { this.hot = 0; this.T = o.auto || 8; o.start?.call(this, q); q.ui.pulse('#b-act', true); }, fire() { this.hot = 1; }, update(q, dt, t) { o.tick?.call(this, q, dt, t); this.T -= dt; if (this.hot || this.T <= 0) { q.ui.pulse('#b-act', false); return true; } }, stop(q) { q.ui.pulse('#b-act', false); o.stop?.call(this, q); } }),
  // somebody talks: lines are [who, text]
  talk: (lines, o = {}) => ({ done: 0, tools: '', help(q, I) { if (q.gnd) { q.f.brake = Math.max(q.f.brake || 0, .2); I.x = I.y = 0; } else I.slow = !q.f.def.dive || Math.abs(q.f.v) > 14; I.boost = false; }, ...o, start(q) { this.over = false; q.ui.talk(val(lines, q), () => { this.over = true; }); o.start?.call(this, q); }, fire(q) { q.ui.talkNext(); }, update(q, dt, t) { o.tick?.call(this, q, dt, t); return this.over; }, stop(q) { q.ui.talk(null); o.stop?.call(this, q); } }),
  // a question with a few big answers: {q, say, o: [{t: text, h: picture}], ok: number, yes, no}
  quiz: (d, o = {}) => ({ done: 0, tools: '', ico: 'talk', text: 'A question!', help(q, I) { if (q.gnd) { q.f.brake = Math.max(q.f.brake || 0, .2); I.x = I.y = 0; } else { I.slow = true; I.y = Math.max(I.y, .02); } I.boost = I.go = false; }, ...o, start(q) { this.over = 0; const v = val(d, q); q.ui.ask(v, n => { q.bad = (q.bad || 0) + n; this.over = 1; v.done?.(n); }); }, update() { return this.over; }, stop(q) { q.ui.ask(null); } }),
  // switch to another ride, right here or at a place
  ride: (id, at, o = {}) => ({ done: 0, start(q) { q.c.ride(val(id, q), at ? val(at, q) : null); o.start?.call(this, q); }, update: () => true }),
  land: (o = {}) => ({ ico: 'land', text: 'Land the plane', tip: 'Tap Land for me, or fly to the runway', landing: true, ...o, goal(q) { const A = q.w.airport; return q.f.state === 'ground' ? null : V2.set(A.x, A.h + 40, A.z); }, help: false, update(q) { return q.f.state === 'ground' && q.f.v < 2; } })
};
// a little friend that swims, flies or runs behind the player (or behind the one before it)
export class Follower {
  constructor(m, { gap = 24, sp = 60, y = 0, turn = 5 } = {}) { this.m = m; this.gap = gap; this.sp = sp; this.y = y; this.turn = turn; this.h = 0; this.v = v3(0, 0, 0); }
  to(p, dt, w) { const m = this.m, d = V.copy(p).sub(m.position); d.y += this.y; const l = d.length(); if (l > this.gap) { const s = Math.min(this.sp, (l - this.gap) * 1.6); d.multiplyScalar(s / l); } else d.multiplyScalar(0); this.v.lerp(d, 1 - Math.exp(-3 * dt)); m.position.addScaledVector(this.v, dt); if (w) { const g = w.ground(m.position.x, m.position.z) + 6; if (m.position.y < g) m.position.y = g; } if (Math.hypot(this.v.x, this.v.z) > 2) { this.h = wrapAngle(this.h + wrapAngle(Math.atan2(-this.v.x, -this.v.z) - this.h) * (1 - Math.exp(-this.turn * dt))); m.rotation.set(clamp(Math.atan2(this.v.y, Math.hypot(this.v.x, this.v.z)), -.6, .6), this.h, 0, 'YXZ'); } return l; }
}
export const starMesh = (s = 1) => { const m = starKit().mesh(starMat()); m.scale.setScalar(s); return m; };
export { wave };
