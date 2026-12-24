// Turns simple measurements into finished 3D aircraft. z runs from the nose (0) to the tail (length), in metres.
import { THREE, Kit, surface, mirrorX, mergeGeos, canvasTex, clamp, lerp, smooth, rng, glowTex, TAU } from './util.js';

const shade = (hex, k) => { const c = new THREE.Color(hex); k < 0 ? c.lerp(new THREE.Color('#000'), -k) : c.lerp(new THREE.Color('#fff'), k); return '#' + c.getHexString(); };
export { shade };

const AF = [1, .8, .6, .4, .25, .13, .05, .012, 0];
const thick = (x, t) => 5 * t * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1015 * x ** 4);

let fanTex, discTex, flameMat, rotorTex;
function shared() {
  if (fanTex) return;
  fanTex = canvasTex(128, 128, c => {
    c.fillStyle = '#15181d'; c.fillRect(0, 0, 128, 128); c.translate(64, 64);
    for (let i = 0; i < 22; i++) { c.rotate(TAU / 22); c.fillStyle = i % 2 ? '#59626e' : '#3d454f'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(30, 6, 62, 16); c.lineTo(62, 2); c.quadraticCurveTo(30, -4, 0, 0); c.fill(); }
    c.fillStyle = '#23282f'; c.beginPath(); c.arc(0, 0, 20, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); for (let a = 0; a < 7; a += .2) c.lineTo(Math.cos(a) * a * 2.4, Math.sin(a) * a * 2.4); c.stroke();
  }); fanTex.userData = { keep: true };
  const disc = (n, blur) => canvasTex(256, 256, c => {
    c.translate(128, 128); for (let i = 0; i < n * 40; i++) { const a = i / (n * 40) * TAU, k = (i % 40) / 40; c.fillStyle = `rgba(30,34,40,${blur * (1 - k)})`; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 124, a, a + TAU / n / 36); c.fill(); }
    c.strokeStyle = 'rgba(255,214,70,.55)'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 121, 0, TAU); c.stroke();
  });
  discTex = disc(3, .32); rotorTex = disc(4, .3); discTex.userData = rotorTex.userData = { keep: true };
  flameMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, k: { value: 0 } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 u;uniform float t,k;void main(){float y=1.-u.y;float d=.75+.25*sin(y*34.-t*40.);vec3 c=mix(vec3(.35,.55,1.),vec3(1.,.45,.08),smoothstep(.0,.45,y));c=mix(c,vec3(1.,.95,.8),smoothstep(.35,.0,y)*d);float a=pow(1.-y,1.3)*d*k;gl_FragColor=vec4(c*a*1.7,a);}'
  }); flameMat.userData.keep = true;
}
export const flameUniforms = () => { shared(); return flameMat.uniforms; };

export class PB {
  constructor(o, pal, name) {
    shared(); this.o = o; this.pal = pal; this.name = (name || 'SKY').toUpperCase(); this.L = o.L;
    this.g = new THREE.Group(); this.root = new THREE.Group(); this.g.add(this.root);
    this.k = new Kit(); this.glass = new Kit(); this.gearK = new Kit(); this.spin = []; this.burners = []; this.tips = []; this.sweep = []; this.flap = []; this.wheelY = 0;
    this.rough = o.rough ?? .38; this.metal = o.metal ?? .12;
  }
  mat(map, extra) { return new THREE.MeshStandardMaterial({ map, roughness: this.rough, metalness: this.metal, envMapIntensity: .9, ...extra }); }
  put(geo, mat, parent = this.root) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; }

  /* ---- lofted body. stations: [z, halfWidth, topHeight, yCentre, exponent=2, bottomHeight=top] ---- */
  loft(st, seg = 32, rings = 44) {
    const z0 = st[0][0], z1 = st[st.length - 1][0];
    const S = st.map(s => [s[0], s[1], s[2], s[3] || 0, s[4] || 2, s[5] ?? s[2]]);
    const at = z => {
      let i = 0; while (i < S.length - 2 && z > S[i + 1][0]) i++;
      const a = S[i], b = S[i + 1], h = b[0] - a[0], t = clamp((z - a[0]) / h), p = S[i - 1] || a, n = S[i + 2] || b, out = [];
      for (let k = 1; k < 6; k++) {
        const d = (b[k] - a[k]) / h, dp = i ? (a[k] - p[k]) / (a[0] - p[0]) : d * (k < 3 || k === 5 ? 1.6 : 1), dn = i < S.length - 2 ? (n[k] - b[k]) / (n[0] - b[0]) : d;
        let m0 = dp * d <= 0 ? 0 : 2 * dp * d / (dp + d), m1 = dn * d <= 0 ? 0 : 2 * dn * d / (dn + d); // monotone cubic: no overshoot
        if (!i) m0 = dp;
        const t2 = t * t, t3 = t2 * t; out[k] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * h * m1;
      }
      return out;
    };
    const pw = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
    const g = surface(rings, seg, (u, v, o) => {
      const uu = u < .5 ? .5 * Math.pow(u * 2, 1.35) : 1 - .5 * Math.pow((1 - u) * 2, 1.1); // more rings at the nose
      const z = lerp(z0, z1, uu), q = at(z), a = v * TAU, e = 2 / q[4], c = -Math.cos(a);
      o[0] = -pw(Math.sin(a), e) * q[1]; o[1] = q[3] + pw(c, e) * (c > 0 ? q[2] : q[5]); o[2] = z;
    }, true, true);
    const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setX(i, (p.getZ(i) - z0) / (z1 - z0));
    g.userData.at = at; return g;
  }
  body(st0, paint, { seg = 36, rings = 52, w = 2048, h = 512, extra } = {}) {
    const st = st0.slice(), a0 = st[0], a1 = st[st.length - 1]; // close blunt noses and tails
    if (a0[1] > .09) st.unshift([a0[0] - a0[1] * .3, .01, .01, a0[3], a0[4]]);
    if (a1[1] > .09) st.push([a1[0] + a1[1] * .12, .01, .01, a1[3], a1[4]]);
    const g = this.loft(st, seg, rings), z0 = st[0][0], z1 = st[st.length - 1][0];
    const t = canvasTex(w, h, (c) => {
      const X = z => (z - z0) / (z1 - z0) * w, A = d => d / 360 * h;
      const F = {
        c, w, h, X, A, L: z1 - z0, pal: this.pal, name: this.name, px: w / (z1 - z0),
        fill: (col, a0 = 0, a1 = 180, za = z0, zb = z1) => F.both(() => { c.fillStyle = col; c.fillRect(X(za), A(a0), X(zb) - X(za), A(a1 - a0)); }),
        both: fn => { c.setTransform(1, 0, 0, -1, 0, h); fn(c); c.setTransform(1, 0, 0, 1, 0, 0); fn(c); }, // y grows from belly (0) to spine (180)
        poly: (col, pts) => F.both(() => { c.fillStyle = col; c.beginPath(); for (const p of pts) c.lineTo(X(p[0]), A(p[1])); c.fill(); }),
        text: (s, z, a, size, col, font = '700', weight) => { // size in metres of body length
          for (const side of [0, 1]) { c.setTransform(1, 0, 0, 1, 0, 0); c.translate(X(z), side ? A(a) : h - A(a)); if (side) c.rotate(Math.PI); c.scale(1, h / (F.circ || 12) / F.px); c.font = `${font} ${size * F.px}px Fredoka, Arial Rounded MT Bold, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, 0, 0); if (weight) { c.strokeStyle = col; c.lineWidth = weight; c.strokeText(s, 0, 0); } }
          c.setTransform(1, 0, 0, 1, 0, 0);
        },
        badge: (z, a, r, draw) => { for (const side of [0, 1]) { c.setTransform(1, 0, 0, 1, 0, 0); c.translate(X(z), side ? A(a) : h - A(a)); if (side) c.rotate(Math.PI); c.scale(r * F.px, r * h / (F.circ || 12)); draw(c); } c.setTransform(1, 0, 0, 1, 0, 0); }
      };
      const mid = g.userData.at((z0 + z1) / 2); F.circ = Math.PI * (mid[1] + (mid[2] + mid[5]) / 2);
      paint(F);
    });
    this.at = g.userData.at; return this.put(g, this.mat(t, extra));
  }
  /* ---- wing/tail surface. sections: [x, y, zLeadingEdge, chord, thickness=.12] ---- */
  lift(sec) {
    const S = sec.map(s => [s[0], s[1], s[2], s[3], s[4] ?? .12]); const N = S.length, last = S[N - 1];
    const T = S.map((s, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(N - 1, i + 1)]; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
    S.push([last[0], last[1], last[2] + last[3] * .02, last[3] * .96, 0]); T.push(T[N - 1]);
    const len = [0]; for (let i = 1; i <= N; i++) len[i] = len[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]) + 1e-4;
    const M = AF.length * 2 - 2;
    const g = surface(N, M, (u, v, o) => {
      const i = Math.round(u * N), j = Math.round(v * M), up = j < AF.length, x = up ? AF[j] : AF[M - j], s = S[i], n = T[i];
      const h = thick(x, s[4]) * s[3] * (up ? 1 : -.75) + (x === 1 ? 0 : 0); o[0] = s[0] + n[0] * h; o[1] = s[1] + n[1] * h; o[2] = s[2] + x * s[3];
    }, false, true);
    const uv = g.attributes.uv; let k = 0; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) uv.setXY(k++, len[i] / len[N], j < AF.length ? AF[j] : AF[M - j]);
    return g;
  }
  wing(sec, { paint, mirror = true, mat, parents, w = 512, h = 256, color } = {}) {
    const g = this.lift(sec), m = mat || this.mat(canvasTex(w, h, c => { c.translate(0, h); c.scale(1, -1); (paint || wingPaint)(c, w, h, this.pal, color); }));
    if (parents) { const r = this.put(g, m, parents[0]), l = this.put(mirrorX(g), m, parents[1]); return [r, l]; }
    if (mirror) { const last = sec[sec.length - 1]; if (!sec.noTip) this.tipsMaybe(last); return this.put(mergeGeos([g, mirrorX(g)]), m); }
    return this.put(g, m);
  }
  tipsMaybe(s) { if (!this.tips.length || Math.abs(s[0]) > Math.abs(this.tips[0].x)) this.tips = [new THREE.Vector3(s[0], s[1], s[2] + s[3]), new THREE.Vector3(-s[0], s[1], s[2] + s[3])]; }
  /* ---- jet engine pod ---- */
  nacelle(x, y, z, r, len, { col = this.pal.nac || this.pal.base, lip = '#d9dee4', fan = true, mirror = true, core = true } = {}) {
    for (const s of mirror && x ? [1, -1] : [1]) {
      this.k.lathe([[r * .93, 0], [r * 1.0, len * .03], [r * 1.06, len * .1]], lip, s * x, y, z, 24, Math.PI / 2);
      this.k.lathe([[r * 1.06, len * .1], [r * 1.12, len * .28], [r * 1.1, len * .5], [r * .98, len * .7], [r * .84, len * .82]], col, s * x, y, z, 24, Math.PI / 2);
      this.k.lathe([[r * .05, len * .8], [r * .84, len * .82]].reverse(), '#23272d', s * x, y, z, 20, Math.PI / 2);
      this.k.lathe([[r * .93, 0], [r * .88, len * .12]].reverse(), '#454c56', s * x, y, z, 24, Math.PI / 2);
      if (core) this.k.lathe([[r * .6, len * .7], [r * .5, len * .92], [r * .22, len * .97], [r * .02, len * 1.12]], '#7a7470', s * x, y, z, 18, Math.PI / 2);
      if (fan) this.fan(s * x, y, z + len * .09, r * .9, s);
      this.burners.push([s * x, y, z + len * .95, r * .62]);
    }
  }
  fan(x, y, z, r, dir = 1) { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 28), new THREE.MeshStandardMaterial({ map: fanTex, roughness: .5, metalness: .4 })); m.position.set(x, y, z); m.rotation.y = Math.PI; this.root.add(m); this.spin.push({ o: m, ax: 'z', v: 9 * dir }); }
  prop(x, y, z, r, n = 3, { col = '#2b2f36', spin = this.pal.accent, tip = '#ffd23c', hub = r * .16, dir = 1, back = false } = {}) {
    const g = new THREE.Group(), k = new Kit(); g.position.set(x, y, z);
    for (let i = 0; i < n; i++) k.at(0, 0, 0, 0, 0, i / n * TAU, 1, q => { q.cbox(r * .13, r * .86, r * .03, col, 0, r * .5, 0, 0, .5, 0); q.cbox(r * .13, r * .08, r * .031, tip, 0, r * .95, 0, 0, .5, 0); });
    k.lathe([[0, -hub * 1.9], [hub * .55, -hub * 1.3], [hub * .9, -hub * .5], [hub, hub * .5]], spin, 0, 0, 0, 16, back ? -Math.PI / 2 : Math.PI / 2);
    const m = k.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4 })); g.add(m);
    const d = new THREE.Mesh(new THREE.CircleGeometry(r, 36), new THREE.MeshBasicMaterial({ map: discTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 })); g.add(d); this.root.add(g);
    this.spin.push({ o: g, ax: 'z', v: 26 * dir, blades: m, disc: d });
  }
  rotor(x, y, z, r, n = 4, { ax = 'y', col = '#2a2e35', v = 22 } = {}) {
    const g = new THREE.Group(), k = new Kit(); g.position.set(x, y, z);
    for (let i = 0; i < n; i++) ax === 'y' ? k.at(0, 0, 0, 0, i / n * TAU, 0, 1, q => { q.cbox(r * .94, .06, r * .055, col, r * .53, 0, 0, .06); q.cbox(r * .05, .062, r * .056, '#ffd23c', r * .97, 0, 0, .06); }) : k.at(0, 0, 0, i / n * TAU, 0, 0, 1, q => q.cbox(.05, r * .94, r * .16, col, 0, r * .5, 0));
    ax === 'y' ? k.cyl(r * .05, r * .06, r * .06, '#555c66', 0, -r * .03, 0) : k.cbox(.12, r * .25, r * .25, '#555c66');
    const m = k.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5 })); g.add(m);
    const d = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ map: rotorTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 })); ax === 'y' ? d.rotation.x = -Math.PI / 2 : d.rotation.y = Math.PI / 2; g.add(d); this.root.add(g);
    this.spin.push({ o: g, ax, v, blades: m, disc: d });
  }
  canopy(z0, z1, y, w, h, col = '#1d3a57', frames = 0) {
    this.glass.add(surface(18, 14, (u, v, o) => { const s = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u * 2 - 1.0 + .16 * (1 - Math.abs(u * 2 - 1))), 2.3))), a = v * Math.PI; o[0] = Math.cos(a) * w * s; o[1] = y + Math.sin(a) * h * s; o[2] = lerp(z0, z1, u); }, false, true), col);
    for (let i = 1; i <= frames; i++) { const u = i / (frames + 1), s = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u * 2 - 1.0 + .16 * (1 - Math.abs(u * 2 - 1))), 2.3))); this.k.at(0, y, lerp(z0, z1, u), 0, 0, 0, [w * s * 1.03, h * s * 1.03, 1], k => k.torus(1, .035, shade(this.pal.base, -.15), 0, 0, 0, 0, 0, 0, 18, Math.PI)); }
  }
  // wheels: [x, z, wheelRadius, pairs, legTopY]
  gear(list, bottomY) {
    this.wheelY = bottomY;
    for (const [x, z, r, n = 1, top = 0] of list) for (const s of x ? [1, -1] : [1]) {
      this.gearK.bar([s * x, top, z], [s * x, bottomY + r, z], r * .16, '#c9ced6', 8);
      for (let i = 0; i < n; i++) for (const q of [-1, 1]) this.gearK.cyl(r, r, r * .5, '#22252a', s * x + q * r * .42 + r * .25, bottomY + r, z + (i - (n - 1) / 2) * r * 2.3, 18, 0, 0, Math.PI / 2).cyl(r * .45, r * .45, r * .56, '#d8dde3', s * x + q * r * .42 + r * .28, bottomY + r, z + (i - (n - 1) / 2) * r * 2.3, 10, 0, 0, Math.PI / 2);
    }
  }
  finish(view) {
    const { root, g, o } = this, add = (k, m) => { if (k.p.length) { const q = k.mesh(m); root.add(q); return q; } };
    add(this.k, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: this.rough, metalness: this.metal, envMapIntensity: .9 }));
    add(this.glass, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .06, metalness: .65, envMapIntensity: 1.5 }));
    if (o.clear) { const q = o.clear(this); root.add(q); }
    const gearM = add(this.gearK, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .2 }));
    const flames = new THREE.Group(); root.add(flames);
    const fg = new THREE.CylinderGeometry(1, .12, 1, 14, 6, true).translate(0, -.5, 0).rotateX(-Math.PI / 2);
    for (const b of this.burners) { const f = new THREE.Mesh(fg, flameMat); f.position.set(b[0], b[1], b[2]); f.userData.r = b[3]; f.scale.set(b[3], b[3], .01); f.visible = false; flames.add(f); }
    // nav lights
    const lights = []; const T = this.tips; if (T.length && !o.noLights) { const mk = (p, c, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.position.copy(p); m.scale.setScalar(s); root.add(m); lights.push(m); }; const s = this.L * .028 + .3; mk(T[1], '#ff3030', s); mk(T[0], '#30ff60', s); mk(new THREE.Vector3(0, this.L * .02, this.L * .985), '#ffffff', s); }
    root.position.z = -(o.cg ?? .5) * this.L;
    const real = Math.max(o.L, (o.span || 0) * .9), disp = (o.disp || 5.4 * Math.pow(real, .42)), sc = disp / real; g.scale.setScalar(sc);
    const wrap = new THREE.Group(); wrap.add(g);
    return { group: wrap, inner: g, root, spin: this.spin, flames: flames.children, tips: T, lights, gear: gearM, sweep: this.sweep, flap: this.flap, size: disp, scale: sc, belly: (this.wheelY || -(o.D || 2) / 2) * sc, cgZ: root.position.z, tick: this.tick };
  }
}

/* ---------- painters ---------- */
export function wingPaint(c, w, h, pal, color) { // origin at leading edge root, y grows to the trailing edge
  const base = color || pal.wing || '#c3c9d1'; c.fillStyle = base; c.fillRect(0, 0, w, h);
  c.fillStyle = shade(base, .5); c.fillRect(0, 0, w, h * .07);
  c.strokeStyle = shade(base, -.28); c.lineWidth = 1.6; c.globalAlpha = .75;
  c.strokeRect(w * .12, h * .74, w * .3, h * .3); c.strokeRect(w * .43, h * .76, w * .2, h * .3); c.strokeRect(w * .68, h * .78, w * .22, h * .3);
  for (let i = 0; i < 5; i++) c.strokeRect(w * (.16 + i * .09), h * .6, w * .08, h * .12); c.beginPath(); c.moveTo(0, h * .3); c.lineTo(w, h * .3); c.moveTo(0, h * .56); c.lineTo(w, h * .56); c.stroke(); c.globalAlpha = 1;
  if (pal.tip) { c.fillStyle = pal.tip; c.fillRect(w * .91, 0, w, h); }
}
export const milWing = (mark = 'star', extra) => (c, w, h, pal, color) => {
  const base = color || pal.wing || pal.base; c.fillStyle = base; c.fillRect(0, 0, w, h); if (pal.camo) camo(c, w, h, pal, 5);
  c.strokeStyle = shade(base, -.3); c.lineWidth = 1.4; c.globalAlpha = .6; c.beginPath(); for (const x of [.2, .45, .7, .9]) { c.moveTo(w * x, 0); c.lineTo(w * x, h); } c.moveTo(0, h * .12); c.lineTo(w, h * .12); c.stroke(); c.strokeRect(w * .15, h * .78, w * .4, h * .3); c.strokeRect(w * .58, h * .78, w * .3, h * .3); c.globalAlpha = 1;
  if (extra) extra(c, w, h, pal);
  if (mark) { c.save(); c.translate(w * .68, h * .45); c.scale(w * .055, h * .15); MARKS[mark](c, pal); c.restore(); }
};
export function camo(c, w, h, pal, seed = 3) {
  const r = rng(seed); for (const col of pal.camo) { c.fillStyle = col; for (let i = 0; i < 9; i++) { const x = r() * w, y = r() * h, s = (.05 + r() * .09) * w; c.beginPath(); for (let a = 0; a < 14; a++) { const q = a / 14 * TAU, d = s * (.6 + r() * .7); c.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d * .55 * h / w * 2.4); } c.closePath(); c.fill(); } }
}
const starPath = (c, n = 5, k = .4) => { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU - Math.PI / 2, d = i % 2 ? k : 1; c.lineTo(Math.cos(a) * d, Math.sin(a) * d); } c.closePath(); };
export const MARKS = {
  star(c) { c.fillStyle = '#fff'; c.fillRect(-1.9, -.32, 3.8, .64); c.fillStyle = '#23407a'; c.beginPath(); c.arc(0, 0, 1.12, 0, TAU); c.fill(); c.fillStyle = '#fff'; starPath(c); c.fill(); },
  round(c) { for (const [r, k] of [[1.25, '#1d3f8f'], [.82, '#fff'], [.45, '#d8232a']]) { c.fillStyle = k; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); } },
  redstar(c) { c.fillStyle = '#d8232a'; starPath(c, 5, .4); c.fill(); }, gold(c) { c.fillStyle = '#ffcf33'; starPath(c); c.fill(); }
};
export const LOGOS = {
  star(c, p) { c.fillStyle = p.accent2 || '#ffd23c'; starPath(c, 5, .45); c.fill(); },
  sun(c, p) { c.fillStyle = p.accent2 || '#ffd23c'; starPath(c, 12, .68); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, .5, 0, TAU); c.fill(); },
  bird(c, p) { c.fillStyle = p.accent2 || '#fff'; c.beginPath(); c.moveTo(-1, .1); c.quadraticCurveTo(-.4, -.2, 0, -.9); c.quadraticCurveTo(.1, -.3, 1, -.5); c.quadraticCurveTo(.4, .1, .5, .7); c.quadraticCurveTo(0, .2, -1, .1); c.fill(); },
  bolt(c, p) { c.fillStyle = p.accent2 || '#ffd23c'; c.beginPath(); for (const q of [[.25, -1.1], [-.6, .15], [-.05, .15], [-.3, 1.1], [.6, -.2], [.05, -.2]]) c.lineTo(...q); c.fill(); },
  wave(c, p) { c.strokeStyle = p.accent2 || '#fff'; c.lineWidth = .3; for (const y of [-.5, .1, .7]) { c.beginPath(); c.moveTo(-1.1, y); c.bezierCurveTo(-.5, y - .7, 0, y + .7, 1.1, y - .2); c.stroke(); } },
  heart(c, p) { c.fillStyle = p.accent2 || '#fff'; c.beginPath(); c.moveTo(0, .9); c.bezierCurveTo(-1.6, -.2, -.8, -1.2, 0, -.4); c.bezierCurveTo(.8, -1.2, 1.6, -.2, 0, .9); c.fill(); },
  rainbow(c) { ['#ff4d4d', '#ff9f2e', '#ffe14a', '#4cd964', '#3aa0ff', '#9b5cff'].forEach((k, i) => { c.strokeStyle = k; c.lineWidth = .17; c.beginPath(); c.arc(0, .6, 1.25 - i * .165, Math.PI, 0); c.stroke(); }); }
};
export const finPaint = (logo, o = {}) => (c, w, h, pal) => {
  const base = o.color || pal.tail || pal.accent; c.fillStyle = base; c.fillRect(0, 0, w, h); if (pal.camo && o.camo) camo(c, w, h, pal, 8);
  if (o.stripes) { ['#ff4d4d', '#ff9f2e', '#ffe14a', '#4cd964', '#3aa0ff'].forEach((k, i) => { c.fillStyle = k; c.fillRect(w * (.2 + i * .13), 0, w * .13, h); }); }
  if (o.tip) { c.fillStyle = o.tip === true ? pal.accent : o.tip; c.fillRect(w * .82, 0, w, h); }
  c.strokeStyle = shade(base, -.3); c.lineWidth = 2; c.globalAlpha = .6; c.beginPath(); c.moveTo(w * .1, h * .72); c.lineTo(w * .92, h * .72); c.stroke(); c.globalAlpha = 1;
  if (logo) { c.save(); const s = o.size || .26; c.transform(0, 1, 1, 0, w * (o.u || .52), h * (o.v || .46)); c.scale(h * s * (o.sx || 1), -w * s * (o.sy || .8)); (LOGOS[logo] || MARKS[logo])(c, pal); c.restore(); }
};
const glassQuad = (F, pts) => { F.poly('#0e1b2c', pts); };
export function cockpit(F, z, len, lo = 112, hi = 178, panes = 3, slant = .35) { // wrap-around windshield
  if (panes === 3) { panes = 2; len *= .72; }
  const st = (hi - lo) / panes; slant *= .45; len *= 1.35;
  for (let i = 0; i < panes; i++) { const a = lo + i * st + .9, b = lo + (i + 1) * st - .9, za = z + (panes - 1 - i) * len * slant, k = i === 0 ? .8 : 1; glassQuad(F, [[za - len * .02, a], [za + len * k, a + 1], [za + len * k * .96, b], [za + len * .08, b]]); F.poly('rgba(140,195,240,.4)', [[za + len * .16, a + st * .5], [za + len * k * .86, a + st * .5], [za + len * k * .86, b - st * .14], [za + len * .2, b - st * .14]]); }
}
export function airline(F, o) {
  const { c, X, A, pal, L } = F, full = o.style === 'full', a = full && pal.repaint ? pal.base : pal.accent, b2 = full && pal.repaint ? pal.accent : pal.accent2 || shade(a, .35), st = o.style || 'swoosh', base = pal.base;
  F.fill(base); const rows = o.rows || [96];
  F.fill(pal.belly || '#b9c1ca', 0, 48);
  if (st === 'cheat') { F.fill(a, 84, 108); F.fill(b2, 78, 82); F.fill(b2, 110, 113); }
  if (st === 'swoosh') { for (const [k, d] of [[b2, .045], [a, 0]]) F.both(() => { c.fillStyle = k; c.beginPath(); c.moveTo(X(L * (.60 - d)), 0); c.bezierCurveTo(X(L * (.70 - d)), A(20), X(L * (.70 - d)), A(120), X(L * (.86 - d)), A(180)); c.lineTo(X(L), A(180)); c.lineTo(X(L), 0); c.fill(); }); }
  if (st === 'belly') { F.both(() => { c.fillStyle = b2; c.beginPath(); c.moveTo(0, A(70)); c.bezierCurveTo(X(L * .3), A(20), X(L * .6), A(40), X(L), A(150)); c.lineTo(X(L), 0); c.lineTo(0, 0); c.fill(); c.fillStyle = a; c.beginPath(); c.moveTo(0, A(58)); c.bezierCurveTo(X(L * .3), A(8), X(L * .6), A(28), X(L), A(135)); c.lineTo(X(L), 0); c.lineTo(0, 0); c.fill(); }); }
  if (st === 'full') { F.fill(a); F.fill(b2, 0, 60); }
  if (st === 'rainbow') { ['#ff4d4d', '#ff9f2e', '#ffe14a', '#4cd964', '#3aa0ff', '#9b5cff'].forEach((k, i) => F.both(() => { c.fillStyle = k; const s = L * (.56 + i * .05); c.beginPath(); c.moveTo(X(s), 0); c.bezierCurveTo(X(s + L * .08), A(40), X(s + L * .08), A(120), X(s + L * .2), A(180)); c.lineTo(X(L), A(180)); c.lineTo(X(L), 0); c.fill(); })); }
  // windows and doors
  const z0 = o.w0 ?? L * .13, z1 = o.w1 ?? L * .84, gap = o.gap || L / 74, ww = gap * .56 * F.px, wh = A((o.wh || 6.5) * 1.25);
  const doors = o.doors || [L * .105, L * .42, L * .66, L * .865];
  F.both(() => {
    for (const r of rows) { const rr = Array.isArray(r) ? r : [r, z0, z1]; for (let z = rr[1]; z < rr[2]; z += gap) { if (doors.some(d => Math.abs(d + gap * .5 - z) < gap * 1.3)) continue; c.fillStyle = '#17263a'; c.beginPath(); c.roundRect(X(z), A(rr[0]) - wh / 2, ww, wh, ww * .4); c.fill(); } }
    c.strokeStyle = 'rgba(40,55,75,.75)'; c.lineWidth = 2; for (const d of doors) for (const r of rows) { const q = Array.isArray(r) ? r : [r, 0, L]; if (d < q[1] - gap * 3 || d > q[2] + gap * 3) continue; c.strokeRect(X(d), A(q[0] - 11), gap * F.px * 1.25, A(18)); }
  });
  if (o.title !== false) F.text(`${F.name} AIR`, o.tz || L * .3, o.ta || 124, o.ts || L * .062, full ? (pal.repaint ? pal.accent : '#fff') : (o.tc || a));
  if (o.nose) F.fill(o.nose, 0, 180, 0, L * .012);
}
export function military(F, o = {}) {
  const { c, X, A, pal, L } = F; F.fill(pal.base); if (pal.camo) F.both(() => camo(c, F.w, F.h / 2, pal, o.seed || 3)); if (pal.belly) F.fill(pal.belly, 0, o.bellyA || 58);
  if (o.stripe) { F.fill(pal.accent, 82, 96); F.fill(pal.accent2 || '#fff', 78, 81); }
  if (o.nose) F.fill(o.nose, 0, 180, 0, L * (o.noseL || .06));
  c.globalAlpha = .4; F.both(() => { c.strokeStyle = shade(pal.base, -.45); c.lineWidth = 1.5; const r = rng(9); for (let i = 1; i < 14; i++) { c.beginPath(); c.moveTo(X(L * i / 14), 0); c.lineTo(X(L * i / 14), A(180)); c.stroke(); } for (const a of [40, 75, 110, 145]) { c.beginPath(); c.moveTo(X(L * .1), A(a)); c.lineTo(X(L), A(a)); c.stroke(); } for (let i = 0; i < 12; i++) c.strokeRect(X(L * (.12 + r() * .75)), A(30 + r() * 120), F.w * .02, A(9)); }); c.globalAlpha = 1;
  if (o.mark) F.badge(L * (o.mz || .68), o.ma || 90, o.mr || L * .028, k => MARKS[o.mark](k, pal));
  if (o.title !== false) F.text(o.title || (F.name === 'CAPTAIN' ? F.name : `CAPT. ${F.name}`), L * (o.tz || .3), o.ta || 96, o.ts || L * .022, o.tc || shade(pal.base, -.6));
  if (o.shark) F.both(() => { // big friendly shark grin
    const z = L * o.shark, q = A(62); c.fillStyle = '#c62828'; c.beginPath(); c.moveTo(0, q * .75); c.quadraticCurveTo(X(z * .5), q * 1.15, X(z), q * 1.5); c.quadraticCurveTo(X(z * .75), q * .5, 0, q * .28); c.fill(); c.fillStyle = '#fff'; const n = 9;
    for (let i = 0; i < n; i++) { const t = i / n, t2 = (i + 1) / n, y = u => q * (.75 + .75 * u * u), yb = u => q * (.28 + 1.22 * u * u); c.beginPath(); c.moveTo(X(z * t), y(t)); c.lineTo(X(z * t2), y(t2)); c.lineTo(X(z * (t + t2) / 2), y((t + t2) / 2) - q * .27); c.fill(); c.beginPath(); c.moveTo(X(z * t), yb(t)); c.lineTo(X(z * t2), yb(t2)); c.lineTo(X(z * (t + t2) / 2), yb((t + t2) / 2) + q * .2); c.fill(); }
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(X(z * .72), A(108), X(z * .1), A(9), 0, 0, TAU); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.ellipse(X(z * .69), A(108), X(z * .05), A(5.5), 0, 0, TAU); c.fill();
  });
}

/* ---------- a whole airliner from a handful of numbers ---------- */
export function airliner(o) {
  return (p) => {
    const { L } = p, R = o.D / 2, H = (o.H || o.D) / 2, W = o.wing, nl = (o.noseLen || 1.5) * o.D, tl = (o.tailLen || 3.1) * o.D, hp = o.hump;
    const st = []; for (const s of [0, .02, .08, .2, .4, .65, 1]) { const r = Math.pow(1 - Math.pow(1 - s, 2.05), .58); st.push([s * nl, R * r, H * r, -H * .24 * Math.pow(1 - s, 2.2), 2]); }
    st[0][1] = st[0][2] = .02; if (o.pointy) st.forEach((q, i) => { const s = [0, .02, .08, .2, .4, .65, 1][i]; q[1] = R * Math.pow(s, .62) + .02; q[2] = H * Math.pow(s, .62) + .02; q[3] = 0; });
    st.push([L * .5, R, H, 0]); for (const s of [0, .25, .5, .75, .93, 1]) { const r = 1 - .9 * Math.pow(s, 1.6); st.push([L - tl + s * tl, R * r, H * r, (1 - r) * H * .72]); }
    if (hp) for (const q of st) { const t = smooth(nl * .3, nl * .95, q[0]) * (1 - smooth(hp - o.D * .4, hp + o.D * 1.4, q[0])); q[5] = q[2]; q[2] += t * H * .52; }
    if (hp) { const add = (z, t) => st.push([z, R, H + H * .52 * t, 0, 2, H]); add(hp, 1); add(hp + o.D * 1.5, 0); st.sort((a, b) => a[0] - b[0]); }
    p.body(st, F => { airline(F, o.livery || {}); cockpit(F, (o.ck || .2) * o.D * (o.pointy ? 3 : 1) + (hp ? o.D * .42 : 0), (o.ckLen || .3) * o.D, ...(o.ckA || (hp ? [140, 178] : [116, 178]))); if (o.mask) F.poly('#0e1b2c', [[nl * .1, 124], [nl * .42, 112], [nl * .5, 122], [nl * .32, 178], [nl * .16, 178]]); o.after?.(F, p); });
    // wing
    const b = W.span / 2, sw = Math.tan((W.sweep || 27) * Math.PI / 180), y0 = W.y ?? -H * .55, z0 = W.z * L, dih = Math.tan((W.dih ?? 5) * Math.PI / 180), fl = W.flex || 0;
    const wy = x => y0 + x * dih + fl * (x / b) ** 2, wz = x => z0 + x * sw, kx = b * (W.kink || .36), kc = lerp(W.root, W.tip, .52);
    const wc = x => x < kx ? lerp(W.root, kc, x / kx) : lerp(kc, W.tip, (x - kx) / (b - kx));
    const S = [0, .12, .24, .36, .55, .75, .92, 1].map(u => { const x = u * b; return [x, wy(x), wz(x), wc(x), lerp(.13, .09, u)]; });
    const e = S[S.length - 1], ts = W.tipStyle || 'blend';
    if (ts === 'blend') S.push([e[0] + .35, e[1] + .3, e[2] + .5, e[3] * .85, .08], [e[0] + .8, e[1] + W.root * .32, e[2] + W.root * .2, e[3] * .4, .08]);
    if (ts === 'raked') S.push([e[0] + b * .07, e[1] + b * .02, e[2] + b * .085, e[3] * .32, .08]);
    if (ts === 'curve') S.push([e[0] + b * .035, e[1] + b * .03, e[2] + b * .04, e[3] * .75, .08], [e[0] + b * .05, e[1] + b * .085, e[2] + b * .085, e[3] * .35, .08]);
    p.wing(S);
    if (ts === 'fence') for (const s of [1, -1]) p.k.extrude([[0, -.1 * W.tip], [W.tip * .5, W.tip * .8], [W.tip * .95, W.tip * .85], [W.tip * 1.1, 0], [W.tip * .95, -W.tip * .6]], .1, p.pal.accent, s * (e[0] + .02), e[1], e[2], 0, -Math.PI / 2);
    p.k.add(p.loft([[z0 - W.root * .25, .1, .1, y0 - .1], [z0 + W.root * .15, R * .92, H * .34, y0 - H * .1], [z0 + W.root * .8, R * .92, H * .34, y0 - H * .1], [z0 + W.root * 1.35, .1, .1, y0]], 20, 14), p.pal.belly || '#b9c1ca');
    for (const [x, r, len, dz = .5] of o.eng || []) { const y = wy(x) - r * 1.28, z = wz(x) - len * dz; p.nacelle(x, y, z, r, len, { col: o.nac || p.pal.nac || p.pal.base }); for (const s of [1, -1]) p.k.add(p.loft([[z + len * .2, .06, .1, y + r * 1.0], [z + len * .5, r * .13, r * .28, y + r * 1.18], [wz(x) + wc(x) * .45, .05, .15, wy(x) - .1]], 8, 8), '#c3c9d1', s * x); }
    // tail
    const T = o.tail || {}, fh = T.h || o.D * 1.55, fc = T.c || o.D * 1.5, fz = L - (T.off ?? fc * 1.35), fy = H * .72, fs = T.sweep ?? .75, tipc = fc * .4;
    p.wing([[0, fy - H * .4, fz - fc * .25, fc * 1.5, .06], [0, fy + H * .25, fz, fc * 1.12, .09], [0, fy + fh * .5, fz + fh * .5 * fs, lerp(fc, tipc, .5), .09], [0, fy + fh, fz + fh * fs, tipc, .09]], { mirror: false, paint: finPaint(o.logo || 'star', { stripes: o.tailStripes }), w: 256, h: 256 });
    const hs = T.hspan || W.span * .33, hy = T.t ? fy + fh * .98 : H * .38, hz = T.t ? fz + fh * fs - tipc * .1 : L - fc * 1.02, hc = T.hc || fc * .75;
    const hS = [[0, hy, hz, hc, .1], [hs / 2, hy + (T.t ? 0 : hs * .05), hz + hs * .3, hc * .4, .09]]; hS.noTip = 1; p.wing(hS, { w: 256, h: 128 });
    p.topY = fy + fh; const gy = -H - (o.legs || o.D * .42); p.gear([[0, nl * .95, o.D * .11, 1, -H * .6], ...(o.gear || [[o.D * .75, z0 + W.root * .75, o.D * .14, 2, y0]])], gy);
    o.more?.(p, { R, H, wy, wz, wc, fy, fh, fz });
  };
}
