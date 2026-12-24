// Tileable noise textures used by the ground, the sea and the clouds.
import { THREE, rng, TAU, clamp } from '../util.js';
function tileNoise(size, freq, seed) { // periodic value-gradient noise in -1..1
  const r = rng(seed), G = new Float32Array(freq * freq * 2); for (let i = 0; i < freq * freq; i++) { const a = r() * TAU; G[i * 2] = Math.cos(a); G[i * 2 + 1] = Math.sin(a); }
  const out = new Float32Array(size * size), f = t => t * t * t * (t * (t * 6 - 15) + 10);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const X = x / size * freq, Y = y / size * freq, xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, u = f(fx), v = f(fy);
    const g = (i, j, dx, dy) => { const k = ((yi + j) % freq * freq + (xi + i) % freq) * 2; return G[k] * dx + G[k + 1] * dy; };
    const a = g(0, 0, fx, fy), b = g(1, 0, fx - 1, fy), c = g(0, 1, fx, fy - 1), d = g(1, 1, fx - 1, fy - 1);
    out[y * size + x] = (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
  } return out;
}
const stack = (size, list) => { const o = new Float32Array(size * size); for (const [f, a, s] of list) { const n = tileNoise(size, f, s); for (let i = 0; i < o.length; i++) o[i] += n[i] * a; } return o; };
function tex(data, size, mip = true) { const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mip; t.anisotropy = 4; t.needsUpdate = true; t.userData = { keep: true }; return t; }
let _d, _w, _p;
export function detailTex() { // R fine grain, G patches, B clumps, A streaks
  if (_d) return _d; const s = 256, a = stack(s, [[8, .5, 1], [16, .4, 2], [32, .35, 3], [64, .3, 4]]), b = stack(s, [[4, .7, 5], [8, .4, 6], [16, .2, 7]]), c = stack(s, [[24, .7, 8], [48, .4, 9]]), D = new Uint8Array(s * s * 4);
  for (let i = 0; i < s * s; i++) { D[i * 4] = clamp(a[i] * .5 + .5) * 255; D[i * 4 + 1] = clamp(b[i] * .5 + .5) * 255; D[i * 4 + 2] = clamp(c[i] * .6 + .5) * 255; D[i * 4 + 3] = 255; } return _d = tex(D, s);
}
export function waveTex() { // RG slope, B height
  if (_w) return _w; const s = 256, h = stack(s, [[6, .5, 11], [12, .4, 12], [24, .3, 13], [48, .16, 14]]), D = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const g = (i, j) => h[((y + j + s) % s) * s + (x + i + s) % s], k = (y * s + x) * 4; D[k] = clamp((g(-1, 0) - g(1, 0)) * 3 + .5) * 255; D[k + 1] = clamp((g(0, -1) - g(0, 1)) * 3 + .5) * 255; D[k + 2] = clamp(g(0, 0) * .6 + .5) * 255; D[k + 3] = 255; } return _w = tex(D, s);
}
export function puffTex() { // 2x2 atlas of soft cloud puffs
  if (_p) return _p; const s = 256, h = s / 2, n = stack(s, [[4, .6, 21], [8, .45, 22], [16, .3, 23], [32, .15, 24]]), D = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const u = (x % h) / h * 2 - 1, v = (y % h) / h * 2 - 1, r = Math.hypot(u, v), k = (y * s + x) * 4, e = clamp((1 - r + n[y * s + x] * .33 * (1 - r * .5)) * 1.6 - .12); D[k] = D[k + 1] = D[k + 2] = clamp(n[y * s + x] * .5 + .62) * 255; D[k + 3] = Math.pow(e, 1.35) * clamp((1 - r) * 5) * 255; } return _p = tex(D, s);
}
