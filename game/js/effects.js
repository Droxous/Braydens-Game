// Smoke, sparks, splashes, fireworks and wing ribbons.
import { THREE, TAU, clamp, lerp } from './util.js';
const _c = new THREE.Color();
class Pool {
  constructor(n, add) {
    this.n = n; this.i = 0; this.d = new Float32Array(n * 16); const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.sz = new Float32Array(n * 2);
    for (const [k, a, s] of [['position', this.pos, 3], ['c', this.col, 4], ['s', this.sz, 2]]) { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); }
    this.u = { scale: { value: 900 }, tint: { value: new THREE.Color('#fff') } };
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: this.u, vertexShader: 'attribute vec4 c;attribute vec2 s;varying vec4 v;varying float h;uniform float scale;void main(){v=c;h=s.y;vec4 m=modelViewMatrix*vec4(position,1.);float z=max(-m.z,.1);gl_PointSize=min(s.x*scale/z,480.);v.a*=smoothstep(3.,16.,z);gl_Position=s.x<=0.?vec4(2.,2.,2.,1.):projectionMatrix*m;}', fragmentShader: `varying vec4 v;varying float h;uniform vec3 tint;void main(){float r=length(gl_PointCoord-.5)*2.;float a=h>.5?smoothstep(1.,.86,r):pow(max(1.-r,0.),1.25);if(a*v.a<.004)discard;vec3 c=v.rgb${add ? '' : '*tint'};gl_FragColor=vec4(c,a*v.a);\n#include <colorspace_fragment>\n}` }));
    this.m.frustumCulled = false; this.m.renderOrder = add ? 32 : 30;
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, col, a, grav, hard, drag) { const o = this.i * 16, d = this.d; this.i = (this.i + 1) % this.n; _c.set(col); d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = life; d[o + 7] = life; d[o + 8] = s0; d[o + 9] = s1; d[o + 10] = _c.r; d[o + 11] = _c.g; d[o + 12] = _c.b; d[o + 13] = a; d[o + 14] = grav; d[o + 15] = (hard ? 1 : 0) + drag * .1; }
  step(dt) {
    const d = this.d, P = this.pos, C = this.col, S = this.sz; for (let i = 0; i < this.n; i++) {
      const o = i * 16; if (d[o + 6] <= 0) { S[i * 2] = 0; continue; } d[o + 6] -= dt; const t = clamp(1 - d[o + 6] / d[o + 7]), dr = 1 - (d[o + 15] % 1) * 10 * dt; d[o + 3] *= dr; d[o + 5] *= dr; d[o + 4] = d[o + 4] * dr - d[o + 14] * dt; d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
      P[i * 3] = d[o]; P[i * 3 + 1] = d[o + 1]; P[i * 3 + 2] = d[o + 2]; C[i * 4] = d[o + 10]; C[i * 4 + 1] = d[o + 11]; C[i * 4 + 2] = d[o + 12]; C[i * 4 + 3] = d[o + 13] * Math.min(1, t * d[o + 7] / .07) * (1 - t * t); S[i * 2] = d[o + 6] > 0 ? lerp(d[o + 8], d[o + 9], Math.sqrt(t)) : 0; S[i * 2 + 1] = d[o + 15] >= 1 ? 1 : 0;
    } for (const k of ['position', 'c', 's']) this.g.attributes[k].needsUpdate = true;
  }
  clear() { this.d.fill(0); }
}
class Ribbon {
  constructor(n = 48) { this.n = n; this.p = new Float32Array(n * 6); const g = this.g = new THREE.BufferGeometry(), a = new Float32Array(n * 2), I = []; for (let i = 0; i < n; i++) { a[i * 2] = a[i * 2 + 1] = 1 - i / (n - 1); if (i < n - 1) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('a', new THREE.BufferAttribute(a, 1)); g.setIndex(I); this.u = { k: { value: 0 }, c: { value: new THREE.Color('#fff') } }; this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: 'attribute float a;varying float v;void main(){v=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v;uniform float k;uniform vec3 c;void main(){gl_FragColor=vec4(c,v*v*k);}' })); this.m.frustumCulled = false; this.m.renderOrder = 31; this.fresh = true; }
  push(p, up, w, shift = true) { const P = this.p, set = i => { P[i * 6] = p.x + up.x * w; P[i * 6 + 1] = p.y + up.y * w; P[i * 6 + 2] = p.z + up.z * w; P[i * 6 + 3] = p.x - up.x * w; P[i * 6 + 4] = p.y - up.y * w; P[i * 6 + 5] = p.z - up.z * w; }; if (this.fresh) { for (let i = 0; i < this.n; i++) set(i); this.fresh = false; } else { if (shift) P.copyWithin(6, 0, (this.n - 1) * 6); set(0); } this.g.attributes.position.needsUpdate = true; }
}
export class Effects {
  constructor(scene) { this.a = new Pool(2600, false); this.b = new Pool(1300, true); this.r = [new Ribbon(), new Ribbon()]; scene.add(this.a.m, this.b.m, this.r[0].m, this.r[1].m); }
  pair() { const L = [new Ribbon(), new Ribbon()]; this.a.m.parent.add(L[0].m, L[1].m); return L; } // wing ribbons for a second player
  puff(p, vx, vy, vz, life, s0, s1, col, a = .5, add = false, grav = 0, hard = false, drag = 0) { (add ? this.b : this.a).add(p.x, p.y, p.z, vx, vy, vz, life, s0, s1, col, a, grav, hard, drag); }
  splash(p, k = 1) { for (let i = 0; i < 26 * Math.min(k, 2); i++) { const a = Math.random() * TAU, s = (5 + Math.random() * 13) * k; this.puff(p, Math.cos(a) * s, (12 + Math.random() * 22) * Math.sqrt(k), Math.sin(a) * s, 1 + Math.random() * .7, 3 * k, 9 * k, i % 3 ? '#ffffff' : '#bfeaff', .75, false, 34); } }
  dust(p, col = '#d8c39a', k = 1) { for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, s = (6 + Math.random() * 12) * k; this.puff(p, Math.cos(a) * s, 4 + Math.random() * 7, Math.sin(a) * s, .9 + Math.random() * .6, 4 * k, 15 * k, col, .5, false, 3, false, 1.4); } }
  sparkle(p, col = '#ffe27a', n = 18, sp = 26) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, b = Math.random() * 2 - 1, q = Math.sqrt(1 - b * b), s = sp * (.5 + Math.random() * .7); this.puff(p, Math.cos(a) * q * s, b * s, Math.sin(a) * q * s, .5 + Math.random() * .5, 5, .5, Math.random() < .3 ? '#ffffff' : col, 1, true, 12); } }
  confetti(p, n = 60, sp = 38, v) { const C = ['#ff4d6d', '#ffd23c', '#35c3f3', '#31c46b', '#8a5cff', '#ff8a1f', '#fff']; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, b = Math.random() * 1.6 - .6, s = sp * (.4 + Math.random()); this.puff(p, Math.cos(a) * s + (v?.x || 0), b * s + 12 + (v?.y || 0), Math.sin(a) * s + (v?.z || 0), 1.6 + Math.random() * 1.4, 1.5, 1.2, C[i % 7], 1, false, 20, true, 1.5); } }
  firework(p, col, k = 1) { const C = col ? [col, '#fff'] : ['#ff4d6d', '#ffd23c', '#35c3f3', '#6dff8a', '#b48aff', '#ff8a1f']; const a0 = C[Math.floor(Math.random() * C.length)], a1 = C[Math.floor(Math.random() * C.length)]; for (let i = 0; i < 90 * k; i++) { const a = Math.random() * TAU, b = Math.random() * 2 - 1, q = Math.sqrt(1 - b * b), s = (i % 3 ? 62 : 36) * (.92 + Math.random() * .16) * k; this.puff(p, Math.cos(a) * q * s, b * s, Math.sin(a) * q * s, 1 + Math.random() * .8, 7 * k, 1.5, i % 3 ? a0 : a1, 1, true, 16, false, 1.1); } this.puff(p, 0, 0, 0, .28, 90 * k, 120 * k, '#fff6d8', .8, true); }
  update(dt, h, fov, light) { this.a.u.scale.value = this.b.u.scale.value = h * .5 / Math.tan(fov * Math.PI / 360); if (light) this.a.u.tint.value.copy(light); this.a.step(dt); this.b.step(dt); }
  clear() { this.a.clear(); this.b.clear(); this.r.forEach(r => { r.fresh = true; r.u.k.value = 0; }); }
}
