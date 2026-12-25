// Sky dome, sun, stars, aurora, clouds and the lighting that goes with them.
import { THREE, rng, TAU, clamp, lerp, damp } from '../util.js';
import { puffTex, detailTex } from './textures.js';
const C = h => new THREE.Color(h);
export const TIMES = {
  day: { name: 'Sunny', top: '#1767d2', mid: '#5fb2f2', hor: '#cfeafb', gnd: '#9db6c4', sun: '#fff3d8', sunI: 2.9, hemiS: '#bfe0ff', hemiG: '#8a8f6a', hemiI: 1.25, el: 44, az: 38, stars: 0, night: 0, cloudL: '#ffffff', cloudD: '#a9c0d6', glow: '#fff1c4', fog: .000095 },
  sunset: { name: 'Sunset', top: '#33408f', mid: '#c9688f', hor: '#ffb36b', gnd: '#8d6a72', sun: '#ffb469', sunI: 3.1, hemiS: '#f0bdd2', hemiG: '#a07a66', hemiI: 1.75, el: 12, az: 212, stars: .15, night: .35, cloudL: '#ffd3a1', cloudD: '#a1638f', glow: '#ff9c4a', fog: .000105 },
  night: { name: 'Night', top: '#070d2b', mid: '#13245a', hor: '#2f4a86', gnd: '#101a36', sun: '#a9c4ff', sunI: 1.25, hemiS: '#6c88d8', hemiG: '#2c385c', hemiI: 1.15, el: 32, az: 148, stars: 1, night: 1, cloudL: '#7f95cc', cloudD: '#26345f', glow: '#dfe9ff', fog: .0001 },
  sea: { name: 'Under water', top: '#7fe6f5', mid: '#2ba6d6', hor: '#1d8fc4', gnd: '#0b4a86', sun: '#d8f6ff', sunI: 2.0, hemiS: '#a8e4ff', hemiG: '#2f6f9a', hemiI: 1.25, el: 72, az: 30, stars: 0, night: 0, cloudL: '#fff', cloudD: '#acd', glow: '#dffaff', fog: .00074 },
  mars: { name: 'Mars day', top: '#b0683f', mid: '#dc9a66', hor: '#f2c79a', gnd: '#a86a48', sun: '#ffe9cf', sunI: 2.9, hemiS: '#ffd9b0', hemiG: '#8a4a30', hemiI: 1.15, el: 36, az: 40, stars: 0, night: 0, cloudL: '#ffe0c0', cloudD: '#c98a60', glow: '#dff0ff', fog: .000085 },
  space: { name: 'Space', top: '#01020a', mid: '#02040f', hor: '#070b1c', gnd: '#05070f', sun: '#ffffff', sunI: 3.4, hemiS: '#5d6f9e', hemiG: '#4a4a52', hemiI: .75, el: 34, az: 48, stars: 1.3, night: .5, cloudL: '#fff', cloudD: '#889', glow: '#ffffff', fog: .00002 }
};
const DOME_V = 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}';
const DOME_F = `varying vec3 d;uniform vec3 top,mid,hor,gnd,sunC,sunD;uniform float stars,aur,t,space,moon,ov,flash,bow;uniform vec3 bowD;uniform sampler2D nz;
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
void main(){vec3 v=normalize(d);float sp=min(space,1.),y=space>1.5?.5:v.y;
vec3 c=mix(hor,mid,smoothstep(0.,.22,y));c=mix(c,top,smoothstep(.12,.75,y));c=mix(c,gnd,smoothstep(0.,-.14,y)*.75);
c=mix(c,vec3(.004,.007,.03),sp*smoothstep(-.12,.5,y+sp*.35));
float sd=max(dot(v,sunD),0.);float low=1.-abs(sunD.y);
c+=sunC*(pow(sd,8.)*.16*low+pow(sd,60.)*.28+pow(sd,420.)*.7*(1.-moon));
float disc=smoothstep(.99935,.9996,sd)*(1.-ov);if(moon>.5){disc=smoothstep(.99885,.9990,sd)*(1.-ov);float cr=texture2D(nz,v.xy*7.).g;c=mix(c,vec3(1.,.98,.9)*(.75+.35*cr),disc);}else c=mix(c,vec3(1.5,1.42,1.2),disc);
if(y>0.&&sp<.6){vec2 q=v.xz/(y+.16);float n=texture2D(nz,q*.085+t*.0006).g*.6+texture2D(nz,q*.31-t*.0009).r*.4;float ci=smoothstep(.52,.86,n)*smoothstep(.02,.3,y)*(1.-sp);c=mix(c,mix(hor,vec3(1.),.35)*(1.-moon*.55),ci*.42);}
if(ov>0.&&y>-.02){vec2 q=v.xz/(y+.16);float n=texture2D(nz,q*.07+t*.0016).g*.62+texture2D(nz,q*.23-t*.0022).g*.38;c*=mix(1.,.66+.68*n,ov*smoothstep(-.02,.14,y));}c+=vec3(.5,.56,.72)*flash*(.25+.75*smoothstep(.9,-.1,y))*ov;
if(bow>0.){float an=acos(clamp(dot(v,normalize(bowD-vec3(0.,.16,0.))),-1.,1.));float b=(an-.63)/.075;if(b>0.&&b<1.&&y>-.02){vec3 rb=clamp(abs(fract((1.-b)*.8+vec3(0.,.667,.333))*6.-3.)-1.,0.,1.);c+=(rb*.62)*bow*sin(b*3.1416)*smoothstep(-.02,.12,y);}}
float st=max(stars,sp)*(1.-ov);if(st>0.&&y>-.05){vec3 g=v*210.;vec3 f=floor(g);float h=h31(f);if(h>.9915){float m=length(fract(g)-.5);float tw=.65+.35*sin(t*2.+h*900.);c+=vec3(.9,.95,1.)*smoothstep(.34,.0,m)*st*tw*smoothstep(-.05,.12,y);}
vec3 mn=vec3(.5,.45,-.74),m1=vec3(.83,0.,.56);float ml=dot(v,mn),mw=exp(-pow(ml*3.4,2.));vec2 mu=vec2(atan(dot(v,m1),dot(v,cross(mn,m1))),ml);float mc=texture2D(nz,mu*vec2(.31,.9)).g,m2=texture2D(nz,mu*vec2(.9,2.3)+.3).r;c+=mix(vec3(.16,.2,.42),vec3(.4,.26,.42),mc)*mw*st*mix(.24,.6,sp)*smoothstep(.3,.85,mc*.65+m2*.45);}
if(aur>0.&&y>.03){vec2 q=v.xz/(y+.35);float w=texture2D(nz,vec2(q.x*.16+t*.004,q.y*.05)).g;float b=sin(q.x*2.2+w*9.+t*.12)*.5+.5;float r=texture2D(nz,vec2(q.x*1.3+w*1.2,t*.008)).r;float a=pow(b,3.)*smoothstep(.05,.24,y)*smoothstep(.95,.4,y)*(.45+r);c+=mix(vec3(.1,1.,.55),vec3(.55,.25,1.),smoothstep(.25,.7,y+w*.2))*a*aur*.85;}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export class Sky {
  constructor(scene, renderer, q) {
    this.scene = scene; this.r = renderer; this.q = q; this.t = 0;
    this.u = { top: { value: C('#1767d2') }, mid: { value: C('#5fb2f2') }, hor: { value: C('#cfeafb') }, gnd: { value: C('#9db6c4') }, sunC: { value: C('#fff') }, sunD: { value: new THREE.Vector3(0, 1, 0) }, stars: { value: 0 }, aur: { value: 0 }, t: { value: 0 }, space: { value: 0 }, moon: { value: 0 }, ov: { value: 0 }, flash: { value: 0 }, bow: { value: 0 }, bowD: { value: new THREE.Vector3(0, 0, -1) }, nz: { value: detailTex() } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: this.u, vertexShader: DOME_V, fragmentShader: DOME_F })); this.dome.frustumCulled = false; this.dome.renderOrder = 5; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight('#fff', 2.8); this.sun.castShadow = true; const sz = q.shadow; this.sun.shadow.mapSize.set(sz, sz); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = q.shadowR / sz * 2.4; Object.assign(this.sun.shadow.camera, { left: -q.shadowR, right: q.shadowR, top: q.shadowR, bottom: -q.shadowR, near: 10, far: 2600 }); scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1); scene.add(this.hemi); scene.fog = new THREE.FogExp2('#cfeafb', .0001);
    this.envScene = new THREE.Scene(); this.envDome = new THREE.Mesh(this.dome.geometry, this.dome.material); this.envDome.frustumCulled = false; this.envScene.add(this.envDome); this.pm = new THREE.PMREMGenerator(renderer); this.night = this.dim = 0; this.wx = null; this.buildClouds();
  }
  dispose() { for (const o of [this.dome, this.clouds]) { o.geometry.dispose(); o.material.dispose(); } this.rt?.dispose(); this.pm.dispose(); this.sun.shadow.map?.dispose(); }
  buildClouds() {
    const n = this.q.clouds, per = 13, N = n * per, r = rng(77), g = new THREE.InstancedBufferGeometry(); g.index = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 2, 1, 3]), 1); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
    this.cl = []; for (let i = 0; i < n; i++) { const c = { x: r() * 17000, z: r() * 17000, y: 620 + r() * 620, p: [] }, L = 170 + r() * 260, D = 120 + r() * 120; for (let k = 0; k < per; k++) { const a = (k / per) * 2 - 1, e = 1 - Math.abs(a) ** 1.7; c.p.push([a * L + (r() - .5) * 60, (r() ** 1.2) * 120 * e, (r() - .5) * D * 1.4, 85 + r() * 95 * (.45 + e), Math.floor(r() * 4), r()]); } this.cl.push(c); }
    this.cA = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.cB = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.cA.setUsage(THREE.DynamicDrawUsage); this.cB.setUsage(THREE.DynamicDrawUsage); g.setAttribute('a', this.cA); g.setAttribute('b', this.cB); g.instanceCount = N;
    this.cu = { map: { value: puffTex() }, lit: { value: C('#fff') }, dark: { value: C('#a9c0d6') }, fogC: { value: C('#fff') }, fd: { value: .0001 }, sunV: { value: new THREE.Vector3() }, op: { value: 1 } };
    this.clouds = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.cu,
      vertexShader: 'attribute vec4 a,b;varying vec2 u,q;varying float s,f,k;uniform float fd;void main(){vec4 m=viewMatrix*vec4(a.xyz,1.);float c=cos(b.z),n=sin(b.z);q=position.xy;vec2 p=vec2(position.x*c-position.y*n,position.x*n+position.y*c);m.xy+=p*a.w;u=(position.xy*.5+.5)*.5+vec2(mod(b.x,2.),floor(b.x*.5))*.5;s=b.y+p.y*.28;float d=-m.z;k=smoothstep(12.,190.,d)*(1.-smoothstep(6400.,8300.,length(m.xyz)));f=1.-exp(-d*d*fd*fd*.55);gl_Position=projectionMatrix*m;}',
      fragmentShader: 'varying vec2 u,q;varying float s,f,k;uniform sampler2D map;uniform vec3 lit,dark,fogC;uniform float op;void main(){vec4 t=texture2D(map,u);float a=t.a*k*op;if(a<.01)discard;vec3 c=mix(dark,lit,clamp(s*.85+t.r*.42-.05,0.,1.));c=mix(c,fogC,f);gl_FragColor=vec4(c,a*.86);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
    })); this.clouds.frustumCulled = false; this.clouds.renderOrder = 20; this.scene.add(this.clouds); this.cf = 0; this.ord = [...Array(N).keys()]; this.tmp = new Float32Array(N * 8); this.dist = new Float32Array(N);
  }
  sortClouds(cam) {
    const P = cam.position, S = 17000, T = this.tmp; let k = 0; const drift = this.t * 7;
    for (const c of this.cl) { let x = (c.x + drift - P.x) % S; if (x < 0) x += S; let z = (c.z - P.z) % S; if (z < 0) z += S; x += P.x - S / 2; z += P.z - S / 2; for (const p of c.p) { const o = k * 8; T[o] = x + p[0]; T[o + 1] = c.y + p[1]; T[o + 2] = z + p[2]; T[o + 3] = p[3]; T[o + 4] = p[4]; T[o + 5] = clamp(p[1] / 120 + .22); T[o + 6] = p[5] * 1.2 - .6; T[o + 7] = 0; this.dist[k] = (T[o] - P.x) ** 2 + (T[o + 1] - P.y) ** 2 + (T[o + 2] - P.z) ** 2; k++; } }
    const D = this.dist; this.ord.sort((a, b) => D[b] - D[a]); const A = this.cA.array, B = this.cB.array; for (let i = 0; i < k; i++) { const o = this.ord[i] * 8; for (let j = 0; j < 4; j++) { A[i * 4 + j] = T[o + j]; B[i * 4 + j] = T[o + 4 + j]; } } this.cA.needsUpdate = this.cB.needsUpdate = true;
  }
  // what the weather does to the light. Above the clouds the sun always shines
  mood() {
    const w = this.wx, p = this.p, u = this.u; if (!w || !p) return; const k = w.k, on = k > 0 || w.flash > 0; if (!on && !this.moody) return; this.moody = on; const G = c => { const l = (c.r * .3 + c.g * .59 + c.b * .11) * w.lum; _g.setRGB(l * w.tint[0], l * w.tint[1], l * w.tint[2]); return c.lerp(_g, k * .9); };
    for (const q of ['top', 'mid', 'hor', 'gnd']) G(u[q].value.set(p[q])); u.mid.value.lerp(u.hor.value, k * .4); u.top.value.lerp(u.mid.value, k * .35); u.sunC.value.set(p.glow).multiplyScalar(1 - k); u.ov.value = k; u.flash.value = w.flash; G(this.horC.set(p.hor)); G(this.cu.lit.value.set(p.cloudL)); G(this.cu.dark.value.set(p.cloudD)).multiplyScalar(1 - k * .25); this.cu.fogC.value.copy(this.horC);
    this.sun.intensity = p.sunI * (1 - w.sun); this.hemi.intensity = p.hemiI * (1 + w.hemi) + w.flash * 1.1; G(this.hemi.color.set(p.hemiS)); this.fogBase = p.fog * (1 + w.fog); this.scene.environmentIntensity = (this.id === 'night' ? .55 : .5) * (1 - k * .3); this.dim = k * (1 - Math.min(1, w.lum)); this.night = Math.max(p.night, k * (w.lum < .5 ? .4 : 0));
  }
  apply(id, zone = {}) {
    const p = { ...TIMES[id], ...(zone.sky?.[id] || {}) }, u = this.u; this.id = id; this.p = p; for (const k of ['top', 'mid', 'hor', 'gnd']) u[k].value.set(p[k]); u.sunC.value.set(p.glow); const e = p.el * Math.PI / 180, a = p.az * Math.PI / 180; this.dir = u.sunD.value.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)); u.stars.value = p.stars; u.moon.value = id === 'night' ? 1 : 0; u.aur.value = (zone.aurora && id === 'night') ? 1 : 0;
    this.sun.color.set(p.sun); this.sun.intensity = p.sunI; this.hemi.color.set(p.hemiS); this.hemi.groundColor.set(p.hemiG); this.hemi.intensity = p.hemiI; this.fogBase = p.fog; this.scene.fog.density = p.fog; this.scene.fog.color.set(p.hor); this.night = p.night; this.cu.lit.value.set(p.cloudL); this.cu.dark.value.set(p.cloudD); this.cu.fogC.value.set(p.hor); this.clouds.visible = !zone.noClouds; this.isSpace = !!zone.space;
    u.space.value = zone.void ? 2 : zone.space ? 1 : 0; u.ov.value = u.flash.value = 0; const bw = u.bow.value; u.bow.value = 0; if (this.rt) this.rt.dispose(); this.rt = this.pm.fromScene(this.envScene, 0, .1, 10); u.bow.value = bw; this.scene.environment = this.rt.texture; this.scene.environmentIntensity = id === 'night' ? .55 : .5; this.horC = C(p.hor); this.moody = true; this.mood();
  }
  update(cam, focus, dt) {
    this.t += dt; this.mood(); const u = this.u; u.t.value = this.t; this.dome.position.copy(cam.position);
    if (!this.isSpace && !this.p.fix) { const s = clamp((cam.position.y - 2000) / 2300); u.space.value = s; this.scene.fog.density = this.fogBase * (1 - s * .55); this.scene.fog.color.copy(this.horC).lerp(_sp, s * .35); this.cu.fd.value = this.scene.fog.density; }
    const R = this.q.shadowR, st = R * 2 / this.q.shadow * 8; this.sun.target.position.set(Math.round(focus.x / st) * st, focus.y, Math.round(focus.z / st) * st); this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, 1200); this.sun.target.updateMatrixWorld();
    if (this.clouds.visible && --this.cf <= 0) { this.cf = 12; this.sortClouds(cam); }
  }
}
const _sp = C('#1c2f66'), _g = C('#fff');
