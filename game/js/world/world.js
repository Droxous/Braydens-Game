// Builds one flying zone: ground, scenery, airport, landmarks and everything that moves.
import { THREE, Kit, kitMat, rng, noise, clamp, lerp, smooth, TAU, canvasTex, glowSprite, glowTex, disposeTree, blob, hash2, WX } from '../util.js';
import { Terrain, SIZE } from './terrain.js';
import { TREES } from './scenery.js';
import { makeAirport } from './airport.js';
import { roadside } from './roadside.js';
import { rampKit, loopKit } from './toykit.js';
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
export const RADIUS = 5900;

function buildingMat(U) {
  const m = new THREE.MeshLambertMaterial({ color: '#fff' }); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aS;varying vec3 vL,vNn;varying vec2 vS;varying float vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vL=(position+vec3(0.,.5,0.))*sc;vNn=normal;vS=aS;').replace('#include <project_vertex>', '#include <project_vertex>\nvD=-mvPosition.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL,vNn;varying vec2 vS;varying float vD;uniform float uNight,uWhite;uniform vec3 uSky;float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}vec3 gE;')
      .replace('#include <map_fragment>', `gE=vec3(0.);if(abs(vNn.y)<.5){float u=abs(vNn.x)>.5?vL.z:vL.x;float y=vL.y;vec2 cs=vS.y<.5?vec2(5.2,4.6):vS.y<1.5?vec2(3.6,4.2):vec2(9.,4.4);vec2 g=vec2(u,y)/cs;vec2 id=floor(g),f=fract(g);float aa=clamp(vD*.0011,.01,.5);
vec2 lo=vS.y<.5?vec2(.24,.26):vS.y<1.5?vec2(.07,.08):vec2(.02,.3);float w=smoothstep(lo.x-aa,lo.x+aa,f.x)*smoothstep(lo.x-aa,lo.x+aa,1.-f.x)*smoothstep(lo.y-aa,lo.y+aa,f.y)*smoothstep(lo.y-aa*.5,lo.y+aa*.5,1.-f.y+.06);
float far=smoothstep(900.,2600.,vD);float av=(1.-2.*lo.x)*(1.-2.*lo.y);w=mix(w,av,far);float r=hh(id+vS.x*91.+floor(vNn.x*2.+vNn.z*3.));vec3 gl=mix(vec3(.07,.13,.21),uSky*.72,.25+.55*r*(vS.y>.5?1.:.55));w*=step(5.,y);
if(y<5.){w=step(.12,fract(u/7.))*step(1.,y)*.9;gl=vec3(.1,.13,.16);r=.9;}
diffuseColor.rgb=mix(diffuseColor.rgb,gl,w);float on=mix(step(.52,r),.45,far);gE=mix(vec3(1.,.74,.36),mix(vec3(.75,.88,1.),vec3(1.,.5,.75),step(.93,r)),step(.8,r))*on*w*uNight*1.05;diffuseColor.rgb*=.74+.26*smoothstep(0.,34.,y);}
else diffuseColor.rgb=mix(diffuseColor.rgb*.82,vec3(.9,.94,1.),uWhite);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=gE;');
  }; return m;
}

export class World {
  constructor(scene, sky, zone, q) { this.scene = scene; this.sky = sky; this.zone = zone; this.q = q; this.g = new THREE.Group(); this.anims = []; this.spots = []; this.cells = new Map(); this.bl = []; this.sectors = []; this.r = rng(zone.seed || 5); this.t = 0; this.dyn = []; this.nightLights = []; this.decks = new Map(); this.loops = []; this.ramps = []; this.life = []; this.pads = []; this.rides = []; this.traffic = []; }
  async build(progress) {
    const z = this.zone; this.scene.add(this.g); z.flats = [...(z.flat0 || [])]; const A = z.airport; if (A) z.flats.push({ x: A.x, z: A.z, hx: 235, hz: 1080, ry: A.ry, h: A.h, blend: A.blend || 380 }); for (const f of z.sites || []) z.flats.push(f);
    this.terrain = new Terrain(z, z.void ? { ...this.q, grid: 64 } : this.q, this.sky); await this.terrain.generate(progress); this.g.add(this.terrain.g); if (z.void) this.terrain.g.visible = false;
    if (A) this.airport = makeAirport(this, A); z.build(this); roadside(this); this.finishBuildings(); progress(1);
  }
  port(A) { return makeAirport(this, A); }
  h(x, z) { return this.terrain.heightAt(x, z); }
  ground(x, z) { const h = this.h(x, z); return this.zone.water === false ? h : Math.max(h, 0); }
  wet(x, z) { return this.zone.water !== false && this.h(x, z) < -.5; }
  // what a wheel stands on: the ground, or a ramp that is not far above it
  floor(x, z, y = 1e9) { let g = this.ground(x, z); const L = this.decks.get(Math.floor(x / 100) * 1000 + Math.floor(z / 100)); if (L) for (const d of L) { const dx = x - d.x, dz = z - d.z, lx = dx * d.c - dz * d.s, lz = dx * d.s + dz * d.c; if (Math.abs(lx) > d.w || Math.abs(lz) > d.l) continue; const t = d.y + d.h * Math.pow(1 - Math.abs(lz) / d.l, 1.15); if (t > g && y > t - 7) g = t; } const T = this.track || this.town; return T ? T.floor(x, z, y, g) : g; }
  // a jump you can take from both sides
  ramp(x, z, ry, { w = 9, l = 30, h = 8, y, col = ['#ff8a1f', '#ffffff'] } = {}) {
    const d = { x, z, w, l, h, y: y ?? this.ground(x, z), c: Math.cos(ry), s: Math.sin(ry) }, R = Math.hypot(w, l); for (let i = Math.floor((x - R) / 100); i <= (x + R) / 100; i++) for (let j = Math.floor((z - R) / 100); j <= (z + R) / 100; j++) { const k = i * 1000 + j; (this.decks.get(k) || this.decks.set(k, []).get(k)).push(d); } this.ramps.push(d);
    this.put(rampKit(w, l, h, col), x, z, { y: d.y, ry }); return d;
  }
  // a flat or sloping piece of road above the ground. It can be moved or switched off later (y = -1e6)
  deck(x, z, w, l, h, y, ry = 0) { const d = { x, z, w, l, h, y, c: Math.cos(ry), s: Math.sin(ry) }, R = Math.hypot(w, l); for (let i = Math.floor((x - R) / 100); i <= (x + R) / 100; i++) for (let j = Math.floor((z - R) / 100); j <= (z + R) / 100; j++) { const k = i * 1000 + j; (this.decks.get(k) || this.decks.set(k, []).get(k)).push(d); } return d; }
  // a trampoline. `to`: the place it throws you to
  pad(x, z, to) { const y = this.floor(x, z), m = this.put(new Kit().torus(4.6, .5, to ? '#ffd12e' : '#ff5648', 0, 1.5, 0, Math.PI / 2, 0, 0, 28).cyl(4.3, 4.3, .3, '#2f6bd8', 0, 1.3, 0, 28).cyl(1.6, 1.6, .34, '#ffffff', 0, 1.34, 0, 20).box(.5, 1.6, .5, '#4a5262', 4.4, 0, 0).box(.5, 1.6, .5, '#4a5262', -4.4, 0, 0).box(.5, 1.6, .5, '#4a5262', 0, 0, 4.4).box(.5, 1.6, .5, '#4a5262', 0, 0, -4.4), x, z, { y }); this.pads.push({ x, y, z, r: 4.6, to, m, sq: 0 }); }
  // drive in at the bottom, go all the way round
  loopRing(x, z, ry, R = 26, col = '#ff5648') { const y = this.ground(x, z) + .3, L = { x, z, ry, R, y, w: 15, off: clamp((this.terrain.road?.w || 13) * .64, 9, 12), c: Math.cos(ry), s: Math.sin(ry) }; this.loops.push(L); this.put(loopKit(R, L.off, col), x, z, { y, ry }); return L; }
  add(o) { this.g.add(o); return o; }
  // put a Kit (or mesh) on the ground. sink keeps feet buried on slopes
  put(k, x, z, { y, ry = 0, s = 1, sink = 0, cast = true } = {}) { const m = k instanceof Kit ? k.mesh() : k; m.position.set(x, (y ?? this.ground(x, z)) - sink, z); m.rotation.y = ry; m.scale.setScalar(s); m.castShadow = cast; m.updateMatrixWorld(true); m.traverse(o => { if (o.isMesh) o.castShadow = cast; }); this.g.add(m); return m; }
  many(k, list, opt = {}) { const geo = k instanceof Kit ? k.geometry() : k, m = new THREE.InstancedMesh(geo, opt.mat || kitMat(), list.length); list.forEach((a, i) => m.setMatrixAt(i, _m.compose(_p.set(a[0], a[1] ?? this.ground(a[0], a[2]), a[2]), _q.setFromAxisAngle(UP, a[3] || 0), _s.setScalar(a[4] || 1)))); m.castShadow = opt.cast !== false; m.receiveShadow = true; m.computeBoundingSphere(); this.g.add(m); return m; }
  anim(fn) { this.anims.push(fn); }
  // something to take a picture of: `p` is where it is right now, `r` how big it is
  animal(name, p, r, fact, up = 0) { this.life.push({ name, p: typeof p === 'function' ? p : () => p, r, fact, up }); }
  photo(name, p, r, fact) { this.life.push({ name, p, r, fact, up: 0, big: true }); }
  spot(name, x, z, y, r, fact, ico) { this.spots.push({ name, x, z, y: y + this.ground(x, z), r, fact, ico, id: this.zone.id + ':' + name }); }
  solid(x, z, hx, hz, top, { y0, ry = 0, bot = -50, into = this.cells } = {}) { const g = y0 ?? this.ground(x, z), b = { x, z, hx, hz, y0: g + bot, y1: g + top, c: Math.cos(ry), s: Math.sin(ry) }, R = Math.hypot(hx, hz); for (let i = Math.floor((x - R) / 200); i <= (x + R) / 200; i++) for (let j = Math.floor((z - R) / 200); j <= (z + R) / 200; j++) { const k = i * 1000 + j; (into.get(k) || into.set(k, []).get(k)).push(b); } return b; }
  hit(p, r) { const k = Math.floor(p.x / 200) * 1000 + Math.floor(p.z / 200); return this.hitIn(this.cells.get(k), p, r) || (this.track || this.town ? this.hitIn((this.track || this.town).boxes.get(k), p, r) : null); }
  hitIn(L, p, r) { if (!L) return null; for (const b of L) { if (p.y - r * .5 > b.y1 || p.y + r * .5 < b.y0) continue; const dx = p.x - b.x, dz = p.z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c; if (Math.abs(lx) < b.hx + r && Math.abs(lz) < b.hz + r) return { b, lx, lz }; } return null; }
  building(x, z, w, h, d, col, { ry = 0, style = 0, y, solid = true } = {}) { const g = y ?? this.ground(x, z) - 2; this.bl.push([x, g, z, w, h, d, ry, col, style, this.r()]); if (solid) this.solid(x, z, w / 2, d / 2, h, { y0: g, ry }); }
  tower(x, z, w, h, d, col, o = {}) { const n = o.steps || 1; let y = o.y ?? this.ground(x, z) - 2; for (let i = 0; i < n; i++) { const k = 1 - i / n * (o.taper || .5), hh = h * (i ? .62 ** i : 1) / (1 + (n > 1 ? .62 : 0) + (n > 2 ? .38 : 0)); this.building(x, z, w * k, hh, d * k, col, { ...o, y }); y += hh; } return y; }
  finishBuildings() {
    if (!this.bl.length) return; this.bu = { uNight: { value: 0 }, uSky: this.sky.u.mid, uWhite: WX.white }; const mat = buildingMat(this.bu), S = 1600, map = new Map(); for (const b of this.bl) { const k = Math.floor(b[0] / S) + ',' + Math.floor(b[2] / S); (map.get(k) || map.set(k, []).get(k)).push(b); }
    for (const L of map.values()) { const g = new THREE.BoxGeometry(1, 1, 1), m = new THREE.InstancedMesh(g, mat, L.length), a = new Float32Array(L.length * 2); g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 2)); L.forEach((b, i) => { m.setMatrixAt(i, _m.compose(_p.set(b[0], b[1] + b[4] / 2, b[2]), _q.setFromAxisAngle(UP, b[6]), _s.set(b[3], b[4], b[5]))); m.setColorAt(i, _c.set(b[7])); a[i * 2] = b[9]; a[i * 2 + 1] = b[8]; }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); this.g.add(m); }
  }
  // sprinkle trees and rocks. test returns a probability 0..1
  scatter(types, count, test, { scale = [.8, 1.4], area = 6600, cx = 0, cz = 0 } = {}) {
    const T = Array.isArray(types) ? types : [types], S = 1750, buckets = new Map(), r = this.r; let made = 0, tries = 0; count = Math.round(count * this.q.trees);
    while (made < count && tries++ < count * 14) { const x = cx + (r() * 2 - 1) * area, z = cz + (r() * 2 - 1) * area, h = this.h(x, z); if (r() > test(x, z, h)) continue; if (this.blocked(x, z)) continue; made++; const t = T[Math.floor(r() * T.length)], k = t + '|' + Math.floor(x / S) + '|' + Math.floor(z / S); (buckets.get(k) || buckets.set(k, []).get(k)).push([x, h - 1, z, r() * TAU, lerp(scale[0], scale[1], r())]); }
    for (const [k, L] of buckets) { const t = TREES[k.split('|')[0]], m = new THREE.InstancedMesh(t.geo(), kitMat(), L.length), tint = t.tint || .16; L.forEach((a, i) => { m.setMatrixAt(i, _m.compose(_p.set(a[0], a[1], a[2]), _q.setFromAxisAngle(UP, a[3]), _s.set(a[4], a[4] * lerp(.85, 1.2, r()), a[4]))); const v = 1 - tint + r() * tint * 2; m.setColorAt(i, _c.setRGB(v * lerp(.94, 1.06, r()), v, v * .97)); }); m.computeBoundingSphere(); m.castShadow = this.q.treeShadow; m.geometry.userData.keep = true; this.g.add(m); this.sectors.push({ m, x: m.boundingSphere.center.x, z: m.boundingSphere.center.z, r: m.boundingSphere.radius, far: t.far || 4200 }); }
  }
  blocked(x, z) { if (this.rail?.on(x, z)) return true; if (this.terrain.roadAt(x, z) < 70) { const R = this.terrain.road; if (R.near(x, z).d < R.w + 20) return true; } for (const f of this.zone.flats) if (!f.trees && this.terrain.flatW(f, x, z) > .93) return true; const L = this.cells.get(Math.floor(x / 200) * 1000 + Math.floor(z / 200)); if (L) for (const b of L) { const dx = x - b.x, dz = z - b.z; if (Math.abs(dx * b.c - dz * b.s) < b.hx + 5 && Math.abs(dx * b.s + dz * b.c) < b.hz + 5) return true; } return false; }
  nearHit(x, z, r) { return !!this.hit(_p.set(x, this.ground(x, z) + 4, z), r); }
  // places where the camera should show more
  zoom(p) { let k = 1; if (this.toys) for (const q of this.toys) k = Math.max(k, q.zoom?.(p) || 1); return k; }
  night(o) { this.nightLights.push(o); }
  // cars that follow the street grid
  cars(n, inside) {
    const G = this.zone.grid; if (!G) return; const k = new Kit().box(4.6, 2, 10, '#fff', 0, .6, 0).box(4, 1.6, 5, '#9fb4c6', 0, 2.5, -.4).cbox(4, .7, .2, '#fff6cf', 0, 1.8, 5).cbox(4, .7, .2, '#ff2d2d', 0, 1.8, -5); n = Math.round(n * this.q.trees); const m = new THREE.InstancedMesh(k.geometry(), kitMat(), n), r = this.r, L = [], c = Math.cos(G.ry || 0), s = Math.sin(G.ry || 0); m.frustumCulled = false; m.castShadow = false; let tries = 0;
    while (L.length < n && tries++ < n * 40) { const o = { ax: r() < .5, line: Math.round((r() * 2 - 1) * 40) * G.B, a: (r() * 2 - 1) * 40 * G.B, d: r() < .5 ? 1 : -1, v: 13 + r() * 12 }; const u = o.ax ? o.a : o.line, v = o.ax ? o.line : o.a, x = u * c + v * s, z = -u * s + v * c; if (inside(x, z)) L.push(o); }
    m.count = L.length; L.forEach((o, i) => m.setColorAt(i, _c.set(['#e23b2e', '#ffcf33', '#f7f9fb', '#2f8bff', '#17191d', '#ffcf33', '#9aa3ad', '#31c46b'][i % 8]))); this.g.add(m);
    this.anim((t, dt) => { L.forEach((o, i) => { o.a += o.v * o.d * dt; const off = o.line + 4 * o.d * (o.ax ? 1 : -1), u = o.ax ? o.a : off, v = o.ax ? off : o.a, x = u * c + v * s, z = -u * s + v * c; if (!inside(x, z)) { o.d *= -1; o.a += o.v * o.d * dt * 3; } const dx = (o.ax ? c : s) * o.d, dz = (o.ax ? -s : c) * o.d; m.setMatrixAt(i, _m.compose(_p.set(x, this.h(x, z) + .3, z), _q.setFromAxisAngle(UP, Math.atan2(dx, dz)), _s.setScalar(1.15))); }); m.instanceMatrix.needsUpdate = true; });
  }
  update(dt, cam, plane, cam2) { // cam2: the second player's view, on a split screen
    this.t += dt; this.terrain.update(cam, dt, cam2); if (this.track) { const c = this.track, d = o => Math.hypot(o.position.x - c.cx, o.position.z - c.cz); c.update(dt, cam2 && d(cam2) < d(cam) ? cam2 : cam); } if (this.town) { if (this.town.fresh) this.town.fresh = false; else this.town.update(dt, cam, plane); } if (this.bu) this.bu.uNight.value = this.sky.night; for (const f of this.anims) f(this.t, dt, plane, cam); this.honk = 0; for (const n of this.nightLights) n.visible = this.sky.night > .25;
    this.see(cam);
  }
  see(cam) { // what this camera needs
    if (this.terrain.wu) this.terrain.water.position.set(Math.round(cam.position.x / 50) * 50, 0, Math.round(cam.position.z / 50) * 50); const Q = this.q.lod; for (const s of this.sectors) s.m.visible = Math.hypot(cam.position.x - s.x, cam.position.z - s.z) - s.r < s.far * Q;
  }
  dispose() { this.scene.remove(this.g); this.track?.dispose(); this.town?.dispose(); disposeTree(this.g); this.terrain.dispose(); }
}
