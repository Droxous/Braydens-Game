// Shared maths, noise and a small geometry kit. Everything in the game is built from code, with no model files.
import * as THREE from '../vendor/three.module.min.js';
export { THREE };

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));
export const wrapAngle = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const pick = (arr, r = Math.random()) => arr[Math.floor(r * arr.length) % arr.length];
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------- gradient noise ---------- */
const P = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
{
  const r = rng(1337), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { const a = r() * TAU; GX[i] = Math.cos(a) * 1.5; GY[i] = Math.sin(a) * 1.5; }
}
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, X = xi & 255, Y = yi & 255;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = P[P[X] + Y], b = P[P[X + 1] + Y], c = P[P[X] + Y + 1], d = P[P[X + 1] + Y + 1];
  const n0 = GX[a] * fx + GY[a] * fy, n1 = GX[b] * (fx - 1) + GY[b] * fy;
  const n2 = GX[c] * fx + GY[c] * (fy - 1), n3 = GX[d] * (fx - 1) + GY[d] * (fy - 1);
  const p = n0 + (n1 - n0) * u, q = n2 + (n3 - n2) * u;
  return p + (q - p) * v;
}
export function fbm(x, y, oct = 4, gain = 0.5) {
  let s = 0, a = 1, t = 0;
  for (let i = 0; i < oct; i++) { s += noise(x, y) * a; t += a; a *= gain; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; }
  return s / t;
}
export function ridge(x, y, oct = 4, gain = 0.5) {
  let s = 0, a = 1, t = 0, w = 1;
  for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(noise(x, y)) * 1.5; n = Math.max(0, n); n *= n; s += n * a * w; w = clamp(n * 1.6); t += a; a *= gain; x = x * 2.07 + 31.3; y = y * 2.07 + 5.1; }
  return s / t;
}
export function cells(x, y) { // Voronoi: [distance to edge-ish, cell random]
  const xi = Math.floor(x), yi = Math.floor(y); let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const h = P[P[(xi + i) & 255] + ((yi + j) & 255)], h2 = P[h + 57];
    const dx = xi + i + h / 256 - x, dy = yi + j + h2 / 256 - y, d = dx * dx + dy * dy;
    if (d < d1) { d2 = d1; d1 = d; id = P[h + h2 & 255] / 255; } else if (d < d2) d2 = d;
  }
  return [Math.sqrt(d2) - Math.sqrt(d1), id];
}
export const hash2 = (x, y) => P[P[Math.floor(x) & 255] + (Math.floor(y) & 255)] / 255;

/* ---------- geometry ---------- */
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n3 = new THREE.Matrix3();
const cache = new Map();
const cached = (key, make) => { let g = cache.get(key); if (!g) cache.set(key, g = make()); return g; };

// Collects many small shapes into one vertex-coloured mesh, so a whole landmark is a single draw call.
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.stack = [new THREE.Matrix4()]; }
  get top() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s));
    this.stack.push(this.top.clone().multiply(m)); return this;
  }
  pop() { this.stack.pop(); return this; }
  at(x, y, z, rx, ry, rz, s, fn) { this.push(x, y, z, rx, ry, rz, s); fn(this); return this.pop(); }
  // colour may be '#rrggbb' or [bottom, top] for a vertical gradient
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)).premultiply(this.top);
    const flip = _m.determinant() < 0; _n3.getNormalMatrix(_m);
    const P0 = geo.attributes.position, N0 = geo.attributes.normal, base = this.p.length / 3;
    let c0, c1, lo, hi;
    if (Array.isArray(color)) { c0 = new THREE.Color(color[0]); c1 = new THREE.Color(color[1]); geo.boundingBox || geo.computeBoundingBox(); lo = geo.boundingBox.min.y; hi = geo.boundingBox.max.y; } else if (color) c0 = _c.set(color).clone(); const K0 = color ? null : geo.attributes.color; // no color: keep the ones it has
    for (let i = 0; i < P0.count; i++) {
      _v.fromBufferAttribute(P0, i); const t = c1 ? (_v.y - lo) / (hi - lo || 1) : 0;
      _v.applyMatrix4(_m); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N0, i).applyMatrix3(_n3).normalize(); this.n.push(_v.x, _v.y, _v.z);
      if (K0) this.c.push(K0.getX(i), K0.getY(i), K0.getZ(i)); else if (c1) { _c.copy(c0).lerp(c1, t); this.c.push(_c.r, _c.g, _c.b); } else this.c.push(c0.r, c0.g, c0.b);
    }
    const I = geo.index; const cnt = I ? I.count : P0.count;
    for (let i = 0; i < cnt; i += 3) {
      const a = I ? I.getX(i) : i, b = I ? I.getX(i + 1) : i + 1, c = I ? I.getX(i + 2) : i + 2;
      flip ? this.i.push(base + a, base + c, base + b) : this.i.push(base + a, base + b, base + c);
    }
    return this;
  }
  // y is the BOTTOM of box/cyl/cone, which makes stacking easy
  box(w, h, d, col, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { return this.at(x, y, z, rx, ry, rz, 1, k => k.add(cached('box', () => new THREE.BoxGeometry(1, 1, 1)), col, 0, h / 2, 0, 0, 0, 0, w, h, d)); }
  cbox(w, h, d, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this.add(cached('box', () => new THREE.BoxGeometry(1, 1, 1)), col, x, y, z, rx, ry, rz, w, h, d); }
  cyl(rt, rb, h, col, x = 0, y = 0, z = 0, seg = 12, rx = 0, ry = 0, rz = 0, open = false) {
    const k = (rt / (rb || 1e-3)).toFixed(3);
    return rb === 0 ? this.at(x, y, z, rx, ry, rz, 1, q => q.add(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), col, 0, h / 2, 0))
      : this.at(x, y, z, rx, ry, rz, 1, q => q.add(cached(`c${k},${seg},${open}`, () => new THREE.CylinderGeometry(+k, 1, 1, seg, 1, open)), col, 0, h / 2, 0, 0, 0, 0, rb, h, rb));
  }
  cone(r, h, col, x = 0, y = 0, z = 0, seg = 12, rx = 0, ry = 0, rz = 0) { return this.cyl(0, r, h, col, x, y, z, seg, rx, ry, rz); }
  ball(r, col, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, seg = 14) { return this.add(cached('s' + seg, () => new THREE.SphereGeometry(1, seg, Math.max(6, seg * .7 | 0))), col, x, y, z, 0, 0, 0, r * sx, r * sy, r * sz); }
  // box with soft rounded edges, centred
  soft(w, h, d, r, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { r = Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001); const g = new THREE.BoxGeometry(1, 1, 1, 5, 5, 5), p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2], T = [0, .4, 1], f = (v, q) => { const i = Math.round((v + .5) * 5), k = i < 3 ? i : 5 - i, e = -q + (k === 0 ? 0 : k === 1 ? r * .32 : r); return i < 3 ? e : -e; }, c = (v, q) => Math.max(-q + r, Math.min(q - r, v)); for (let i = 0; i < p.count; i++) { const a = [f(p.getX(i), H[0]), f(p.getY(i), H[1]), f(p.getZ(i), H[2])], b = a.map((v, j) => c(v, H[j])), m = a.map((v, j) => v - b[j]), l = Math.hypot(...m) || 1; p.setXYZ(i, b[0] + m[0] / l * r, b[1] + m[1] / l * r, b[2] + m[2] / l * r); n.setXYZ(i, m[0] / l, m[1] / l, m[2] / l); } return this.add(g, col, x, y, z, rx, ry, rz); }
  dome(r, col, x = 0, y = 0, z = 0, sy = 1, seg = 18) { return this.add(cached('d' + seg, () => new THREE.SphereGeometry(1, seg, 8, 0, TAU, 0, Math.PI / 2)), col, x, y, z, 0, 0, 0, r, r * sy, r); }
  rock(r, col, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, ry = 0) { return this.add(cached('rock', () => blob(1, .28, 5)), col, x, y, z, 0, ry, 0, r * sx, r * sy, r * sz); }
  torus(R, r, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 24, arc = TAU) { return this.add(new THREE.TorusGeometry(R, r, 8, seg, arc), col, x, y, z, rx, ry, rz); }
  // straight bar between two points
  bar(a, b, r, col, seg = 6, r2 = r) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length() || 1e-3;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), e = new THREE.Euler().setFromQuaternion(q);
    return this.cyl(r2, r, len, col, ...a, seg, e.x, e.y, e.z);
  }
  tube(pts, r, col, seg = 24, rad = 6) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))); return this.add(new THREE.TubeGeometry(c, seg, r, rad), col); }
  lathe(pts, col, x = 0, y = 0, z = 0, seg = 20, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg), col, x, y, z, rx, ry, rz); }
  pyramid(w, h, col, x = 0, y = 0, z = 0, ry = 0) { return this.at(x, y, z, 0, ry + Math.PI / 4, 0, 1, k => k.add(cached('pyr', () => { const g = new THREE.CylinderGeometry(0, Math.SQRT1_2, 1, 4, 1).toNonIndexed(); g.computeVertexNormals(); return g; }), col, 0, h / 2, 0, 0, 0, 0, w, h, w)); }
  // gable roof, ridge runs along z
  roof(w, h, d, col, x = 0, y = 0, z = 0, ry = 0) { return this.at(x, y, z, 0, ry, 0, 1, k => k.add(cached('roof', () => { const s = new THREE.Shape([new THREE.Vector2(-.5, 0), new THREE.Vector2(.5, 0), new THREE.Vector2(0, 1)]); return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5); }), col, 0, 0, 0, 0, 0, 0, w, h, d)); }
  extrude(pts, depth, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2), col, x, y, z, rx, ry, rz); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); return g;
  }
  mesh(mat) { const m = new THREE.Mesh(this.geometry(), mat || kitMat()); m.castShadow = true; m.receiveShadow = true; return m; }
}
// weather that every surface shares: how wet, how snowy, how hard it rains, and where the puddles are
export const WX = { wet: { value: 0 }, white: { value: 0 }, rain: { value: 0 }, pud: { value: null } };
// lets snow settle on top of things and rain darken them
export function snowy(m, k = 1) {
  m.onBeforeCompile = s => { s.uniforms.uWet = WX.wet; s.uniforms.uWhite = WX.white; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 sn=objectNormal;\n#ifdef USE_INSTANCING\nsn=mat3(instanceMatrix)*sn;\n#endif\nvUp=normalize(mat3(modelMatrix)*sn).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp;uniform float uWet,uWhite;').replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb*=1.-.2*uWet;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.9,.94,1.),uWhite*${k.toFixed(2)}*smoothstep(.22,.72,vUp));`); };
  m.customProgramCacheKey = () => 'snowy' + k; return m;
}
let _km; export const kitMat = () => _km || (_km = snowy(new THREE.MeshLambertMaterial({ vertexColors: true })));

// lumpy sphere for rocks and tree tops
export function blob(r, amp, seed, detail = 2) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { _v.fromBufferAttribute(p, i); const k = 1 + amp * (noise(_v.x * 1.7 / r + seed, _v.y * 1.7 / r + _v.z * 1.3 / r) * 1.2); p.setXYZ(i, _v.x * k, _v.y * k, _v.z * k); }
  g.computeVertexNormals(); return g;
}

// Parametric surface. fn(u,v,out) writes xyz. wrapV joins the seam so shading stays smooth.
export function surface(nu, nv, fn, wrapV = true, flip = false) {
  const p = new Float32Array((nu + 1) * (nv + 1) * 3), uv = new Float32Array((nu + 1) * (nv + 1) * 2), idx = [], o = [0, 0, 0];
  let k = 0, t = 0;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { fn(i / nu, j / nv, o); p[k++] = o[0]; p[k++] = o[1]; p[k++] = o[2]; uv[t++] = i / nu; uv[t++] = j / nv; }
  const w = nv + 1;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (wrapV) { const n = g.attributes.normal; for (let i = 0; i <= nu; i++) { const a = i * w, b = a + nv; _v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, _v.x, _v.y, _v.z); n.setXYZ(b, _v.x, _v.y, _v.z); } }
  return g;
}
export function mirrorX(g) {
  const m = g.clone(), p = m.attributes.position, n = m.attributes.normal, I = m.index;
  for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
  if (I) for (let i = 0; i < I.count; i += 3) { const a = I.getX(i); I.setX(i, I.getX(i + 1)); I.setX(i + 1, a); }
  return m;
}
export function mergeGeos(list) { // position+normal+uv
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const p = new Float32Array(nv * 3), n = new Float32Array(nv * 3), u = new Float32Array(nv * 2), I = new Uint32Array(ni); let a = 0, b = 0;
  for (const g of list) { p.set(g.attributes.position.array, a * 3); n.set(g.attributes.normal.array, a * 3); if (g.attributes.uv) u.set(g.attributes.uv.array, a * 2); const ia = g.index.array; for (let i = 0; i < ia.length; i++) I[b + i] = ia[i] + a; a += g.attributes.position.count; b += ia.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
export function canvasTex(w, h, paint, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = opts.aniso || 4; if (opts.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
let _glow; export const glowTex = () => _glow || (_glow = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.75)'); g.addColorStop(.45, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }));
export function glowSprite(color, size, opacity = 1) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.scale.setScalar(size); return s; }
export function disposeTree(o) { o.traverse(m => { if (m.isInstancedMesh) m.dispose(); if (m.geometry && !m.geometry.userData.keep) m.geometry.dispose(); const ms = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []; for (const x of ms) if (!x.userData.keep && x !== _km) { if (x.map && x.map !== _glow && !x.map.userData?.keep) x.map.dispose(); x.dispose(); } }); }
