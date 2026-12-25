// One airport per zone: runway, terminal, tower, lights and a few parked planes.
import { THREE, Kit, canvasTex, glowTex, TAU, rng, snowy } from '../util.js';
import { PLANES, makePlane } from '../planes.js';
import { save } from '../save.js';
let rwTex;
function runwayTex() { return rwTex || (rwTex = canvasTex(256, 4096, (c, w, h) => {
  c.fillStyle = '#4a4d52'; c.fillRect(0, 0, w, h); const r = rng(4); for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${r() < .5 ? '20,22,26' : '150,152,156'},${.04 + r() * .06})`; c.fillRect(r() * w, r() * h, 6 + r() * 30, 2 + r() * 30); } c.fillStyle = 'rgba(15,16,18,.35)'; for (const y of [.1, .9]) c.fillRect(w * .3, h * (y - .035), w * .4, h * .07);
  c.fillStyle = '#f4f5f6'; c.fillRect(8, 0, 6, h); c.fillRect(w - 14, 0, 6, h); for (let y = 640; y < h - 640; y += 110) c.fillRect(w / 2 - 4, y, 8, 60);
  for (const f of [0, 1]) { c.save(); if (f) { c.translate(w, h); c.rotate(Math.PI); } for (let i = 0; i < 8; i++) c.fillRect(24 + i * 27 + (i > 3 ? 10 : 0), h - 170, 15, 130); c.font = '700 84px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText(f ? '27' : '09', w / 2, h - 205); for (const x of [64, 168]) { c.fillRect(x, h - 760, 24, 180); } for (const y of [1000, 1200]) for (const x of [50, 74, 170, 194]) c.fillRect(x, h - y, 12, 90); c.restore(); }
})); }
export function makeAirport(w, A) {
  runwayTex().userData = { keep: true }; const g = new THREE.Group(); g.position.set(A.x, A.h, A.z); g.rotation.y = A.ry; w.g.add(g); const L = 900, W = 56, snow = A.snow, moon = A.moon;
  const flat = (geo, mat, y) => { const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), mat); m.position.y = y; m.receiveShadow = true; g.add(m); return m; }, po = n => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n * 4 });
  flat(new THREE.PlaneGeometry(W, L * 2), snowy(new THREE.MeshLambertMaterial({ map: runwayTex(), ...po(3) }), .5), .55);
  const tar = snowy(new THREE.MeshLambertMaterial({ color: snow ? '#7d858e' : moon ? '#6b6d74' : '#5b5e63', ...po(1) }), .55), S = -1; // terminal side is -x
  flat(new THREE.PlaneGeometry(24, L * 1.7), tar, .4).position.x = S * 88; for (const z of [-L * .8, -L * .3, L * .3, L * .8]) { const m = flat(new THREE.PlaneGeometry(90, 24), tar, .4); m.position.set(S * 48, .4, z); } { const m = flat(new THREE.PlaneGeometry(105, 760), tar, .4); m.position.x = S * 150; }
  const line = new THREE.MeshLambertMaterial({ color: '#ffcf33', ...po(5) }); flat(new THREE.PlaneGeometry(.8, L * 1.66), line, .6).position.x = S * 88;
  const k = new Kit(), X = S * 215; // terminal
  const C1 = moon ? '#dfe5ee' : '#f3f5f7', C2 = A.color || '#ff7a1a';
  k.box(34, 15, 330, C1, X, 0, 0).box(35, 7, 326, '#22405c', X, 4.6, 0).box(44, 2.4, 344, C2, X, 15, 0); for (let i = -2; i < 3; i++) k.cyl(9, 9, 46, '#fff', X - 23, 17, i * 66, 20, 0, 0, -Math.PI / 2); for (let i = -2; i < 3; i++) k.box(26, 4.4, 5, '#c9d0d7', X + 28, 5.4, i * 62 + 16).cyl(2, 2, 5.4, '#8b939c', X + 38, 0, i * 62 + 16, 8);
  k.cyl(5, 6.5, 48, '#eef1f4', X - 6, 0, 215, 14).cyl(11, 7, 6, C2, X - 6, 46, 215, 14).cyl(12.5, 11, 8, '#1b3a55', X - 6, 52, 215, 14).cyl(6, 13, 4, '#fff', X - 6, 60, 215, 14).cyl(.4, .4, 14, '#d7263d', X - 6, 64, 215, 6);
  for (const z of [-260, -330]) { k.box(52, 15, 58, '#cfd6dd', X, 0, z).cyl(29, 29, 58, C2, X, 7, z - 29, 24, Math.PI / 2).box(1, 16, 42, '#5b6875', X + 28.6, 0, z); }
  if (!moon) for (const z of [-60, 30, 120, 190]) k.box(3, 3.4, 7, '#ffcf33', S * 176, .6, z).box(3, 2, 3, '#fff', S * 176, 4, z - 1); // little trucks
  const mesh = k.mesh(); g.add(mesh); const cs = Math.cos(A.ry), sn = Math.sin(A.ry), W2 = (x, z) => [A.x + x * cs + z * sn, A.z - x * sn + z * cs]; const so = (x, z, hx, hz, top) => { const p = W2(x, z); w.solid(p[0], p[1], hx, hz, top, { y0: A.h, ry: A.ry }); }; so(X, 0, 22, 172, 27); so(X - 6, 215, 11, 11, 66); so(X, -295, 28, 66, 30);
  // lights
  const P = [], Co = [], add = (x, z, c, y = 1.6) => { P.push(x, y, z); const q = new THREE.Color(c); Co.push(q.r, q.g, q.b); }; for (let z = -L; z <= L; z += 50) for (const s of [1, -1]) add(s * 30, z, '#ffe9b0'); for (let i = -4; i < 5; i++) { add(i * 6, -L - 3, '#ff3b3b'); add(i * 6, L + 3, '#35ff7a'); } for (let i = 1; i < 9; i++) for (const s of [1, -1]) for (const x of [-4, 0, 4]) add(x, s * (L + 18 + i * 24), '#ffffff'); for (let z = -L * .8; z < L * .8; z += 40) for (const s of [1, -1]) add(S * 88 + s * 13, z, '#3a7bff');
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(Co, 3)); const lm = new THREE.PointsMaterial({ size: 8, map: glowTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }); g.add(new THREE.Points(lg, lm)); w.anim(() => { lm.size = 6 + w.sky.night * 12; lm.opacity = .55 + w.sky.night * .45; });
  // windsock
  const sock = new Kit(); for (let i = 0; i < 5; i++) sock.cyl(1.6 - i * .22, 1.8 - i * .22, 2.4, i % 2 ? '#fff' : '#ff5a1f', 0, 0, i * 2.4, 10, Math.PI / 2, 0, 0, true); const sm = sock.mesh(); sm.material = sm.material.clone(); sm.material.side = THREE.DoubleSide; sm.position.set(48, 11, 420); g.add(sm); g.add(new Kit().cyl(.25, .3, 12, '#fff', 48, 0, 420, 6).mesh()); w.anim(t => { sm.rotation.y = .6 + Math.sin(t * .7) * .2; sm.rotation.x = .12 + Math.sin(t * 2.3) * .08; });
  // parked planes
  if (!moon) (A.park || ['a320', 'b777', 'atr', 'crj']).slice(0, w.q.parked).forEach((id, i) => { const d = PLANES.find(p => p.id === id), p = makePlane(d, { name: save.name, paint: 0 }); p.lights.forEach(l => l.visible = false); p.group.position.set(S * 152, .5 - p.belly, -124 + i * 62 + 16); p.group.rotation.y = Math.PI / 2; g.add(p.group); const q = W2(S * 152, -124 + i * 62 + 16); w.rides.push({ id, m: p.group, x: q[0], z: q[1], y: A.h, h: A.ry + Math.PI / 2, size: p.size, runway: true }); });
  for (const [x, z] of [[-196, 196], [-120, 196]]) { const q = W2(x, z); w.pad(q[0], q[1]); }
  return { x: A.x, z: A.z, h: A.h, ry: A.ry, L, W, toWorld: W2, local(x, z) { const dx = x - A.x, dz = z - A.z; return [dx * cs - dz * sn, dx * sn + dz * cs]; } };
}
