// Everything that belongs to the road and the boat route: lane marks, jumps, the start gate and friendly traffic.
import { THREE, Kit, kitMat, canvasTex, clamp, damp, lerp, rng, TAU } from '../util.js';
import { vehicleGeo } from '../vehicles.js';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
const RAMP = [['#ff8a1f', '#ffffff'], ['#2f8bff', '#ffffff'], ['#31c46b', '#ffffff'], ['#ff4d6d', '#ffffff'], ['#8a5cff', '#ffffff']];

export function roadside(w) {
  const z = w.zone, { car, boat } = w.terrain.routes, r = rng(z.id.length * 7 + 3); if (!car) return; const c = {};
  if (!z.dirt) { // dashes down the middle
    const L = []; for (let s = 12; s < car.len - 8; s += 22) L.push(s); const g = new THREE.PlaneGeometry(.8, 8).rotateX(-Math.PI / 2), m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: z.dash || '#ffd34a', polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }), L.length);
    L.forEach((s, i) => { const a = car.pos(s - 4, 0, {}), b = car.pos(s + 4, 0, {}), ya = w.h(a.x, a.z), yb = w.h(b.x, b.z); m.setMatrixAt(i, M.compose(P.set((a.x + b.x) / 2, (ya + yb) / 2 + .22, (a.z + b.z) / 2), Q.setFromEuler(E.set(Math.atan2(yb - ya, 8), a.h, 0, 'YXZ')), S.set(1, 1, 1))); }); m.receiveShadow = true; m.frustumCulled = false; w.g.add(m);
  }
  if (!z.noRamps) for (const [i, u] of [.055, .19, .34, .5, .66, .83].entries()) { const s = u * car.len, side = (i % 2 ? 1 : -1) * car.w * .46, q = car.pos(s, side, c); if (!w.nearHit(q.x, q.z, 26)) w.ramp(q.x, q.z, q.h, { w: Math.min(5.6, car.w * .44), l: 26, h: 6.5 + (i % 3), y: w.h(q.x, q.z), col: RAMP[i % 5] }); }
  startGate(w, car, false); if (boat) { startGate(w, boat, true); for (const [i, u] of [.1, .24, .4, .56, .72, .88].entries()) { if (boat.len < 2500 && i % 3) continue; const q = boat.pos(u * boat.len, i % 2 ? 24 : -24, c); w.ramp(q.x, q.z, q.h, { w: 11, l: 34, h: 8 + (i % 2) * 3, y: 0, col: RAMP[(i + 2) % 5] }); } buoys(w, boat); }
  traffic(w, car, z.cars || ['taxi', 'van', 'pickup', 'super', 'bus', 'dump'], Math.round((z.space ? 5 : 16) * w.q.trees + 3), r, false, z.space ? ['rover'] : null); if (boat) traffic(w, boat, z.boats || ['speed', 'tug', 'sail'], boat.len < 2500 ? 1 : Math.round(5 * w.q.trees + 2), r, true);
}
// a banner over the first metres of the route
function startGate(w, R, wet) {
  const q = R.pos(wet ? 40 : 30, 0, {}), W = wet ? 46 : R.w + 5, y = wet ? 0 : w.h(q.x, q.z), k = new Kit(); for (const e of [1, -1]) k.cyl(1.5, 1.5, 26, ['#ff5648', '#ff8a1f'], e * W, -4, 0, 12).ball(2.6, '#ffd12e', e * W, 23, 0); if (wet) for (const e of [1, -1]) k.cyl(5, 6, 5, '#ff5648', e * W, -2.4, 0, 16).cyl(5.05, 5.6, 1.4, '#ffffff', e * W, 0, 0, 16); w.put(k, q.x, q.z, { y, ry: q.h });
  const t = canvasTex(1024, 128, (c, a, b) => { for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { c.fillStyle = (i + j) % 2 ? '#fff' : '#17191d'; c.fillRect(i * 32, j * 32, 32, 32); } c.fillStyle = '#ff5648'; c.fillRect(250, 0, 524, b); c.fillStyle = '#fff'; c.font = '700 96px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('START', a / 2, b / 2 + 6); });
  const m = new THREE.Mesh(new THREE.BoxGeometry(W * 2, W / 4, 1), new THREE.MeshBasicMaterial({ map: t })); m.position.set(q.x, y + 20, q.z); m.rotation.y = q.h; m.castShadow = true; w.g.add(m);
}
function buoys(w, R) { const L = [[], []], c = {}; for (let s = 90, i = 0; s < R.len - 30; s += 130, i++) for (const e of [1, -1]) { const q = R.pos(s, e * (R.len < 2500 ? 40 : 52), c); if (w.h(q.x, q.z) < -1.5) L[e > 0 ? 0 : 1].push([q.x, 0, q.z, 0, 1]); } const B = col => new Kit().cyl(2.6, 3.2, 3, col, 0, -1, 0, 14).cone(2.2, 6, col, 0, 2, 0, 12).cyl(1.35, 1.75, 1.3, '#ffffff', 0, 4.1, 0, 12).ball(.8, '#ffd12e', 0, 8.4, 0); if (L[0].length) w.many(B('#ff4d4d'), L[0], { cast: false }); if (L[1].length) w.many(B('#2ecf5b'), L[1], { cast: false }); }
// vehicles that follow the route both ways and hop out of the way when you bump them
function traffic(w, R, ids, n, r, wet, only) {
  const T = (only || ids).map(id => ({ id, g: vehicleGeo(id), L: [] })), c = {}, lane = wet ? 34 : R.w * .5; for (let i = 0; i < n; i++) { const t = T[i % T.length]; t.L.push({ s: (i + .5) / n * R.len, d: i % 2 ? 1 : -1, v: (wet ? 13 : 20) + r() * 7, y: 0, vy: 0, a: 0, side: 0 }); }
  for (const t of T) { if (!t.L.length) continue; t.wet = wet; w.traffic.push(t); const m = t.m = new THREE.InstancedMesh(t.g.geo, t.g.mat, t.L.length); m.castShadow = true; m.frustumCulled = false; w.g.add(m); }
  let far = 0; w.anim((t, dt, pl) => { for (const q of T) if (q.m) { let n = 0; q.L.forEach((o, i) => {
    if (o.off > 0) { o.off -= dt; o.D = 1e9; return; } o.k = w.foot && o.D < 44 ? 0 : damp(o.k ?? 1, 1, 1.5, dt); o.s += o.v * o.k * o.d * dt; if (R.open) { if (o.s > R.len - 60) o.d = -1; if (o.s < 60) o.d = 1; } else o.s = (o.s + R.len) % R.len; R.pos(o.s, lane * o.d + o.side, c); const h = c.h + (o.d < 0 ? Math.PI : 0), D = o.D = Math.hypot(pl.x - c.x, pl.z - c.z); o.x = c.x; o.z = c.z; o.h = h; if (w.honk && D < 150 && !o.vy) { o.vy = 20; o.side += o.d * 4; } if (dt && w.driver && !w.foot && D < 13 && Math.abs(pl.y - (o.fy ?? pl.y)) < 9 && !o.vy) { o.vy = 26; o.side += (Math.random() < .5 ? -1 : 1) * 7; w.driver('traffic'); } if (o.vy) { o.y += o.vy * dt; o.vy -= 44 * dt; o.a += dt * 5.6; if (o.y <= 0) { o.y = o.vy = o.a = 0; } } else o.side = damp(o.side, 0, .5, dt);
    if (D < 2800) { const b = wet ? Math.sin(t * 1.1 + i) * .35 - q.g.draft : 0, y = wet ? 0 : w.floor(c.x, c.z, 1e9), y2 = wet ? 0 : w.floor(c.x - Math.sin(h) * 6, c.z - Math.cos(h) * 6, 1e9); o.fy = y; m4(q.m, n++, c.x, y + b + o.y, c.z, wet ? Math.sin(t + i) * .03 : clamp(Math.atan2(y2 - y, 6), -.5, .5), h, o.a); } }); q.m.count = n; q.m.visible = n > 0; q.m.instanceMatrix.needsUpdate = true; } });
  const m4 = (m, i, x, y, z, p, h, a) => m.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(p, h, a * (a > TAU ? 0 : 1), 'YXZ')), S.set(1, 1, 1)));
}
