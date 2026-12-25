// Car soccer: the giant ball, the goals, and robot drivers who play along. The field is always there, so you can also just drive in and play.
import { THREE, Kit, clamp, lerp, wrapAngle, canvasTex, disposeTree, TAU } from './util.js';
import { sfx } from './audio.js';
import { makePlane, planeById } from './planes.js';
import { Drive, poseRide } from './drive.js';
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion();
export const TEAMC = ['#2a8cff', '#ff4a3d'];
export const HL = 190, HW = 122, GW = 40, GH = 34, GD = 26, CR = 46, R0 = 9; // half length, half width, half goal, goal height and depth, round corners, ball size

/* ---------- models ---------- */
let bt; const ballTex = () => bt || (bt = canvasTex(512, 256, (c, w, h) => { // 12 dark patches and 20 white ones
  const P = [], g = (1 + Math.sqrt(5)) / 2, u = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; }; for (const a of [1, -1]) for (const b of [g, -g]) P.push(u(0, a, b), u(a, b, 0), u(b, 0, a)); for (const a of [1, -1]) for (const b of [1, -1]) { for (const d of [1, -1]) P.push(u(a, b, d)); P.push(u(0, a / g, b * g), u(a / g, b * g, 0), u(b * g, 0, a / g)); }
  const im = c.createImageData(w, h); for (let y = 0; y < h; y++) { const t = (y + .5) / h * Math.PI, sy = Math.sin(t), cy = Math.cos(t); for (let x = 0; x < w; x++) { const a = x / w * TAU, X = -Math.cos(a) * sy, Z = Math.sin(a) * sy; let b = -2, s = -2, k = 0; for (let i = 0; i < 32; i++) { const d = X * P[i][0] + cy * P[i][1] + Z * P[i][2] + (i < 12 ? .012 : 0); if (d > b) { s = b; b = d; k = i; } else if (d > s) s = d; } const e = clamp((b - s) / .03), v = k < 12 ? 32 : lerp(70, 252, e), o = (y * w + x) * 4; im.data[o] = v; im.data[o + 1] = v + (k < 12 ? 6 : 0); im.data[o + 2] = v + (k < 12 ? 20 : 2); im.data[o + 3] = 255; } } c.putImageData(im, 0, 0);
}), bt.userData.keep = 1, bt);
export const ballMesh = (r = R0, glow) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 24), new THREE.MeshStandardMaterial({ map: ballTex(), roughness: .45, ...(glow ? { emissive: glow, emissiveIntensity: .55, emissiveMap: ballTex() } : {}) })); m.castShadow = true; return m; };
const netTex = () => { const t = canvasTex(64, 64, c => { c.clearRect(0, 0, 64, 64); c.strokeStyle = '#ffffff'; c.lineWidth = 7; c.strokeRect(0, 0, 64, 64); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
export function goalMesh(col) { // opening towards -z, the net behind it
  const g = new THREE.Group(), k = new Kit(), r = 1.5; for (const s of [1, -1]) k.cyl(r, r, GH, '#ffffff', s * GW, 0, 0, 14).cyl(r * 1.9, r * 1.9, 9, col, s * GW, 0, 0, 14).bar([s * GW, GH, 0], [s * GW, GH * .55, GD], .7, '#e8ecf0', 8).bar([s * GW, GH * .55, GD], [s * GW, 0, GD], .7, '#e8ecf0', 8); k.bar([-GW, GH, 0], [GW, GH, 0], r, '#ffffff', 14).bar([-GW, GH * .55, GD], [GW, GH * .55, GD], .7, '#e8ecf0', 8); g.add(k.mesh());
  const mt = (a, b) => { const t = netTex(); t.repeat.set(a / 5, b / 5); return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false }); }, pl = (pts, a, b) => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); G.setIndex([0, 1, 2, 0, 2, 3]); G.computeVertexNormals(); g.add(new THREE.Mesh(G, mt(a, b))); }, H = GH * .55, L = Math.hypot(GD, GH - H);
  pl([[-GW, 0, GD], [GW, 0, GD], [GW, H, GD], [-GW, H, GD]], GW * 2, H); pl([[-GW, H, GD], [GW, H, GD], [GW, GH, 0], [-GW, GH, 0]], GW * 2, L); for (const s of [1, -1]) pl([[s * GW, 0, 0], [s * GW, 0, GD], [s * GW, H, GD], [s * GW, GH, 0]], GD, GH * .8); const p = new THREE.Mesh(new THREE.PlaneGeometry(GW * 2, GD).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .35, depthWrite: false })); p.position.set(0, .35, GD / 2); g.add(p); return g;
}

/* ---------- the field ---------- */
// Blue starts at +z and shoots at the red goal at -z.
export class Pitch {
  constructor(w, x, z) { this.w = w; this.x = x; this.z = z; this.y = w.h(x, z); this.g = new THREE.Group(); this.g.position.set(x, this.y, z); w.g.add(this.g); this.balls = []; this.goal = null; this.assist = 0; this.score = [0, 0]; this.wait = 0; this.t = 0; this.addBall(); (w.toys || (w.toys = [])).push(this); w.anim((t, dt) => this.update(dt, t)); }
  inside(p, m = 0) { return Math.abs(p.x - this.x) < HW + m && Math.abs(p.z - this.z) < HL + m; }
  zoom(p) { return this.inside(p, 30) ? 1.5 : 1; }
  addBall(o = {}) { const r = o.r || R0, b = { r, m: ballMesh(r, o.glow), p: new THREE.Vector3(o.x || 0, o.y ?? r, o.z || 0), v: new THREE.Vector3(), on: true, cool: 0, home: [o.x || 0, o.z || 0], s0: 1 }; b.ring = new THREE.Mesh(new THREE.RingGeometry(r * .8, r * 1.02, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .6, depthWrite: false })); this.g.add(b.m, b.ring); this.balls.push(b); return b; }
  only(n) { while (this.balls.length > n) { const b = this.balls.pop(); this.g.remove(b.m, b.ring); b.m.geometry.dispose(); b.m.material.dispose(); } }
  // drop a ball from the sky
  serve(b = this.balls[0], x = b.home[0], z = b.home[1], y = 70) { b.p.set(x, y, z); b.v.set(0, 0, 0); b.on = true; b.last = -1; b.fresh = 1; }
  world(b, out = new THREE.Vector3()) { return out.copy(b.p).add(this.g.position); }
  // everything that can kick: cars, robot cars, planes, dinosaurs ...
  who() { return [...(this.w.who || []), ...(this.w.bots || [])]; }
  update(dt, t) {
    this.t = t; const W = this.who(), near = W.some(o => Math.hypot(o.f.pos.x - this.x, o.f.pos.z - this.z) < 900); if (!near) return; const n = dt > .02 ? 3 : 2, d = Math.min(dt, .05) / n; for (let k = 0; k < n; k++) for (const b of this.balls) if (b.on) this.move(b, d, W);
    for (let i = 0; i < this.balls.length; i++) for (let j = i + 1; j < this.balls.length; j++) { const a = this.balls[i], b = this.balls[j], q = V.copy(b.p).sub(a.p), l = q.length() || 1, o = a.r + b.r - l; if (o <= 0 || !a.on || !b.on) continue; q.divideScalar(l); a.p.addScaledVector(q, -o / 2); b.p.addScaledVector(q, o / 2); const k = V2.copy(a.v).sub(b.v).dot(q); if (k > 0) { a.v.addScaledVector(q, -k * .95); b.v.addScaledVector(q, k * .95); } }
    for (const b of this.balls) { b.cool -= dt; b.m.visible = b.ring.visible = b.on; b.m.position.copy(b.p); const l = Math.hypot(b.v.x, b.v.z); if (l > .3) { b.m.quaternion.premultiply(Q.setFromAxisAngle(N.set(b.v.z / l, 0, -b.v.x / l), l * dt / b.r)); } b.ring.position.set(b.p.x, .5, b.p.z); const h = clamp((b.p.y - b.r) / 60); b.ring.scale.setScalar(1 + h * .8); b.ring.material.opacity = h > .04 ? .75 : 0; if (b.gone > 0 && (b.gone -= dt) <= 0) { b.gone = 0; b.in = false; if (this.after) this.after(b); else this.serve(b); } }
  }
  move(b, dt, W) {
    const { p, v, r } = b, air = p.y > r + .3; v.y -= 46 * dt; const f = Math.exp(-(air ? .08 : .5) * dt); v.x *= f; v.z *= f; const sp = v.length(); if (sp > 190) v.multiplyScalar(190 / sp); p.addScaledVector(v, dt);
    if (p.y < r) { p.y = r; if (v.y < -9) { if (v.y < -20) sfx.thud?.(clamp(-v.y / 80)); v.y *= -.58; } else v.y = 0; }
    const s = Math.sign(p.z) || 1, mouth = Math.abs(p.x) < GW - 1 && p.y < GH; if (Math.abs(p.z) > HL - r && mouth || b.in) { // in the goal
      b.in = Math.abs(p.z) > HL - r * .4; if (b.in) { const X = GW - r; if (Math.abs(p.x) > X) { p.x = X * Math.sign(p.x); v.x *= -.3; } if (Math.abs(p.z) > HL + GD - r) { p.z = s * (HL + GD - r); v.z *= -.18; v.x *= .5; } if (p.y > GH * .7 - r * .3 && v.y > 0) v.y = 0; if (Math.abs(p.z) > HL + r * .55 && !b.gone) { b.gone = 2.4; const side = s < 0 ? 0 : 1; this.score[side]++; if (this.goal) this.goal(side, b); else this.free(side, b); } }
    } else { // walls all round, with round corners
      const X = HW - r, Z = HL - r, cx = X - CR, cz = Z - CR, ax = Math.abs(p.x), az = Math.abs(p.z), sx = Math.sign(p.x) || 1; let nx = 0, nz = 0, o = 0; if (ax > cx && az > cz) { const dx = ax - cx, dz = az - cz, d = Math.hypot(dx, dz); if (d > CR) { nx = -dx / d * sx; nz = -dz / d * s; o = d - CR; } } else if (ax > X) { nx = -sx; o = ax - X; } else if (az > Z) { nz = -s; o = az - Z; }
      if (o > 0) { p.x += nx * o; p.z += nz * o; const k = v.x * nx + v.z * nz; if (k < 0) { v.x -= 1.72 * k * nx; v.z -= 1.72 * k * nz; if (k < -26 && b.cool <= 0) { b.cool = .2; sfx.pop(); } } }
      // the grass slopes up at the edge, so the ball rolls back
      if (!air) { const m = 26; if (ax > X - m) v.x -= sx * 13 * dt * (ax - X + m) / m; if (az > Z - m && ax > GW) v.z -= s * 13 * dt * (az - Z + m) / m; }
    }
    // a ball that stays at the edge for long hops back to the middle
    if (!b.in && (Math.abs(p.x) > HW - 38 || Math.abs(p.z) > HL - 38)) { if ((b.edge = (b.edge || 0) + dt) > 7) { b.edge = 0; const l = Math.hypot(p.x, p.z) || 1; v.set(-p.x / l * 62, 34, -p.z / l * 62); sfx.boing(); } } else b.edge = 0;
    for (const o of W) this.touch(b, o);
  }
  touch(b, o) {
    const f = o.f, S = o.pl.size, P = f.pos, { p, v, r } = b, fly = !f.settle, dx = p.x + this.x - P.x, dy = p.y + this.y - P.y, dz = p.z + this.z - P.z; if (Math.abs(dx) + Math.abs(dz) > S + r * 2 || Math.abs(dy) > S + r) return; const s = Math.sin(f.h), c = Math.cos(f.h), lx = dx * c - dz * s, lz = dx * s + dz * c, a = S * (fly ? .42 : .2), e = S * .43, h = S * .2, qx = clamp(lx, -a, a), qy = clamp(dy, -h, h), qz = clamp(lz, -e, e); let ex = lx - qx, ey = dy - qy, ez = lz - qz, d = Math.hypot(ex, ey, ez); if (d > r) return;
    if (d < .01) { ex = 0; ey = .3; ez = lz > 0 ? 1 : -1; d = Math.hypot(ey, ez); } N.set((ex * c + ez * s) / d, ey / d, (-ex * s + ez * c) / d); const push = r - d; p.x += N.x * push; p.z += N.z * push; if (N.y > 0) p.y += N.y * push; const U = f.vel, k = (U.x - v.x) * N.x + (U.y - v.y) * N.y + (U.z - v.z) * N.z; if (k <= 0) return; const sp = Math.hypot(U.x, U.z), hard = f.boostK > .5 ? 1.24 : 1;
    v.addScaledVector(N, k * 1.42 * (o.team === 1 && o.skill !== undefined ? .55 + .4 * o.skill : 1) * hard); v.x += U.x * .1; v.z += U.z * .1; v.y = Math.max(v.y, sp * (.16 + .12 * hard * (f.boostK > .5)));
    // helping foot: the ball turns a little towards the goal
    const T = o.team, g = T === 0 ? -1 : 1, A = o.assist ?? (T >= 0 ? this.assist : 0); if (A) { const tx = clamp(p.x, -GW * .6, GW * .6) * .4 - p.x, tz = g * (HL + 12) - p.z, l = Math.hypot(tx, tz), m = Math.hypot(v.x, v.z); if (v.x * tx + v.z * tz > -.2 * l * m) { const nx = lerp(v.x / (m || 1), tx / l, A), nz = lerp(v.z / (m || 1), tz / l, A), q = Math.hypot(nx, nz) || 1; v.x = nx / q * m; v.z = nz / q * m; } }
    b.last = T ?? -1; b.who = o; b.fresh = 0; if (b.cool <= 0 && k > 7) { b.cool = .22; sfx.kick?.(clamp(k / 70)); o.on?.(b, k); if (k > 24) this.w.fx?.sparkle(this.world(b, V).addScaledVector(N, -r), '#ffffff', 10, 24); }
  }
  // a rocket or a cannon ball hits
  blast(at, R = 34, k = 1) { let hit = false; for (const b of this.balls) { if (!b.on) continue; const d = this.world(b, V).sub(at), l = d.length(); if (l > R + b.r) continue; hit = true; d.y = Math.max(d.y, l * .25); b.v.addScaledVector(d.normalize(), 85 * k * (1 - .5 * clamp(l / (R + b.r)))); b.last = 0; } return hit; }
  near(p, r = 6) { return this.balls.some(b => b.on && this.world(b, V).distanceTo(p) < b.r + r); }
  // no match: just for fun
  free(side, b) { const w = this.w, p = this.world(b, new THREE.Vector3()); sfx.cheer(); sfx.win(); w.fx?.confetti(p, 90, 50); w.fx?.firework(V.copy(p).setY(p.y + 60), null, 1); w.yell?.(); w.tell?.('GOAL!', '', 1500); this.board?.(this.score); if (side === 0 || side === 1) w.gift?.(1); }
}

/* ---------- robot drivers ---------- */
const bodyOf = (id, paint) => makePlane(planeById(id), { paint: paint || 0, name: 'Robo' });
export class Bot {
  constructor(scene, w, id, { team = 1, skill = .8, paint = 0, tag } = {}) { this.w = w; this.scene = scene; this.pl = bodyOf(id, paint); this.f = new Drive(); this.f.setPlane(this.pl); this.team = team; this.skill = skill; this.I = { x: 0, y: 0, boost: false, slow: false }; this.stuck = 0; this.t = Math.random() * 9; this.mode = 'ball'; scene.add(this.pl.group); if (tag) { this.tag = tag; scene.add(tag); } (w.bots || (w.bots = [])).push(this); }
  put(x, z, h) { this.f.drop(this.w, x, z, h, 0); this.pose(0, 0); }
  // drive to a place. returns how far it is
  to(x, z, go = 1) { const f = this.f, I = this.I, e = wrapAngle(Math.atan2(f.pos.x - x, f.pos.z - z) - f.h), d = Math.hypot(f.pos.x - x, f.pos.z - z); I.x = clamp(-e * 2.6, -1, 1); I.y = Math.abs(e) > 1.7 ? .55 : go; I.slow = false; return d; }
  // soccer: get behind the ball, then push it to the other goal
  play(P, dt, mate) {
    const f = this.f, I = this.I, me = this.team, g = me === 0 ? -1 : 1, X = f.pos.x - P.x, Z = f.pos.z - P.z; this.t += dt; I.boost = false; let b = null, bd = 1e9; for (const q of P.balls) { if (!q.on || q.gone > 0) continue; const d = Math.hypot(q.p.x - X, q.p.z - Z); if (d < bd) { bd = d; b = q; } } if (!b) { this.to(P.x + (mate ? 40 : -40), P.z - g * HL * .55, .6); I.y *= .7; return; }
    const lead = clamp(bd / 90, 0, 1.1), bx = clamp(b.p.x + b.v.x * lead * .7, -HW + 8, HW - 8), bz = clamp(b.p.z + b.v.z * lead * .7, -HL + 8, HL - 8), tx = 0, tz = g * HL; let gx = tx - bx, gz = tz - bz, l = Math.hypot(gx, gz) || 1; gx /= l; gz /= l; const aim = Math.sin(this.t * .7) * (1 - this.skill) * .9, ax = gx * Math.cos(aim) - gz * Math.sin(aim), az = gx * Math.sin(aim) + gz * Math.cos(aim);
    if (mate && this.back) { const k = Math.abs(b.p.z - -g * HL) > 170; if (k) { this.to(P.x + clamp(b.p.x * .5, -50, 50), P.z + lerp(-g * HL * .7, b.p.z, .35), .8); return; } } // the friend stays back and guards the goal
    const dot = ((bx - X) * ax + (bz - Z) * az) / (Math.hypot(bx - X, bz - Z) || 1); let x = bx, z = bz, go = 1; if (dot < .55) { const side = Math.sign((X - bx) * az - (Z - bz) * ax) || 1, q = 34; x = bx - ax * q + az * side * (dot < -.1 ? 26 : 8); z = bz - az * q - ax * side * (dot < -.1 ? 26 : 8); go = .85; } else { I.boost = dot > .93 && bd > 40 && this.skill > .75 && Math.sin(this.t * .9) > .2; }
    this.to(P.x + clamp(x, -HW + 8, HW - 8), P.z + clamp(z, -HL + 6, HL - 6), go); if (Math.abs(f.v) < 5) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2); if (this.stuck > .9) { this.rev = 1; this.stuck = 0; } if (this.rev > 0) { this.rev -= dt; I.slow = true; I.boost = false; I.x = -I.x; }
  }
  update(dt, held) { const f = this.f, I = this.I; if (held) { I.x = I.y = 0; I.boost = I.slow = false; f.hold = .1; } const n = dt > .026 ? 2 : 1; for (let k = 0; k < n; k++) f.update(dt / n, I, this.w); this.pose(dt, this.t); }
  pose(dt, t) { const f = this.f, p = this.pl, a = f.trick?.a || 0; p.group.position.copy(f.pos); p.group.rotation.set(f.pt(), f.h + (f.trick?.k === 'spin' ? a : 0), f.r + (f.trick?.k === 'roll' ? a : 0), 'YXZ'); poseRide(p, { v: f.v, steer: f.steer, wet: f.wet && !f.air, boat: f.boat, sq: f.sq }, dt, t, 0); for (const m of p.flames || []) m.visible = f.boostK > .3; if (this.tag) this.tag.position.set(f.pos.x, f.pos.y + p.size * .34 + 4, f.pos.z); }
  drop() { this.scene.remove(this.pl.group); if (this.tag) this.scene.remove(this.tag); const L = this.w.bots, i = L.indexOf(this); if (i >= 0) L.splice(i, 1); disposeTree(this.pl.group); }
}
// cars nudge each other instead of driving through
export function nudge(L) { for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i].f, b = L[j].f, dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz) || .01, r = (L[i].pl.size + L[j].pl.size) * .3; if (d > r || Math.abs(a.pos.y - b.pos.y) > 8) continue; const k = (r - d) * .5 / d; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k; const t = performance.now(); if (Math.abs(a.v - b.v) > 12 && t - (nudge.t || 0) > 600) { nudge.t = t; sfx.boing(); a.sqv = b.sqv = -1.4; } } }
