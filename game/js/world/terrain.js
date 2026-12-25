// The ground: a height grid turned into distance-based chunks, coloured by a map texture, plus the sea.
import { THREE, clamp, lerp, smooth, noise, WX, snowy } from '../util.js';
import { detailTex, waveTex } from './textures.js';
import { ROUTES, Route } from './routes.js';
export const SIZE = 14000;
const tick = () => new Promise(r => setTimeout(r));

export class Terrain {
  constructor(zone, q, sky) { this.z = zone; this.q = q; this.sky = sky; this.N = q.grid; this.g = new THREE.Group(); this.chunks = []; }
  // rectangular or round levelled areas (runways, city blocks, landmark sites)
  flatW(f, x, z) {
    let dx = x - f.x, dz = z - f.z; if (f.r) return 1 - smooth(f.r, f.r + (f.blend || 200), Math.hypot(dx, dz));
    const c = Math.cos(f.ry || 0), s = Math.sin(f.ry || 0), lx = Math.abs(dx * c - dz * s) - f.hx, lz = Math.abs(dx * s + dz * c) - f.hz; return 1 - smooth(0, f.blend || 260, Math.hypot(Math.max(lx, 0), Math.max(lz, 0)));
  }
  rawH(x, z) { let h = this.z.height(x, z); for (const f of this.z.flats || []) { const w = this.flatW(f, x, z); if (w > 0) h = lerp(h, f.h, w); } return h; }
  async generate(progress) {
    const N = this.N, W = N + 1, H = this.H = new Float32Array(W * W), zc = this.z; let last = performance.now(); const S = SIZE;
    const breathe = async p => { if (performance.now() - last > 24) { progress(p); await tick(); last = performance.now(); } };
    for (let j = 0; j < W; j++) { for (let i = 0; i < W; i++) H[j * W + i] = this.rawH((i / N - .5) * S, (j / N - .5) * S); await breathe(j / W * .45); }
    this.layRoad(); const col = new Uint8Array(N * N * 4), nor = new Uint8Array(N * N * 4), cs = S / N, o = [0, 0, 0, 0], wide = Math.max(2, Math.round(60 / cs)) , hasW = zc.water !== false, A = zc.airport, air = A && zc.flats.find(f => f.x === A.x && f.z === A.z);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = H[j * W + i], b = H[j * W + i + 1], c = H[(j + 1) * W + i], d = H[(j + 1) * W + i + 1], h = (a + b + c + d) / 4, dx = (a + c - b - d) / 2 / cs, dz = (a + b - c - d) / 2 / cs, l = Math.sqrt(dx * dx + dz * dz + 1), sl = 1 - 1 / l;
        const x = ((i + .5) / N - .5) * S, z = ((j + .5) / N - .5) * S, k = (j * N + i) * 4; o[3] = 0; zc.color(x, z, h, sl, o); if (o[3] && air && this.flatW(air, x, z) > .35) { o[3] = 0; const n = noise(x / 90, z / 90) * 14; o[0] = 96 + n; o[1] = 158 + n; o[2] = 62; }
        const i0 = Math.max(0, i - wide), i1 = Math.min(N, i + wide), j0 = Math.max(0, j - wide), j1 = Math.min(N, j + wide), avg = (H[j * W + i0] + H[j * W + i1] + H[j0 * W + i] + H[j1 * W + i]) / 4, ao = clamp(1 + (h - avg) * .007, .72, 1.16);
        col[k] = clamp(o[0] * ao, 0, 255); col[k + 1] = clamp(o[1] * ao, 0, 255); col[k + 2] = clamp(o[2] * ao, 0, 255); col[k + 3] = clamp(o[3]) * 255;
        nor[k] = (dx / l * .5 + .5) * 255; nor[k + 1] = (dz / l * .5 + .5) * 255; nor[k + 2] = 255 / l; nor[k + 3] = clamp((h + 48) / 64) * 255;
      } await breathe(.45 + j / N * .45);
    }
    const T = (d, srgb) => { const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    this.colT = T(col, true); this.norT = T(nor); this.colData = col;
    this.material(); this.buildChunks(); if (zc.apron !== false) this.buildApron(); if (hasW) this.buildWater(); progress(.95); await tick();
  }
  // the road: smooth the ground under it and remember how far every spot is from its middle line
  layRoad() {
    const D = ROUTES[this.z.id] || {}, N = this.N, W = N + 1, H = this.H, cs = SIZE / N; this.routes = {}; if (D.boat) (this.routes.boat = new Route(D.boat, null, true)).paint(N, SIZE, 100, (i, j, s, d) => { const k = j * W + i; H[k] = Math.min(H[k], lerp(-8, H[k], smooth(34 + cs * .7, 94, d))); }); if (!D.car) return;
    const R = this.road = this.routes.car = new Route(D.car, (x, z) => this.heightAt(x, z)), t = new Uint8Array(N * N * 4).fill(255), A = this.z.airport && this.z.flats.find(f => f.x === this.z.airport.x && f.z === this.z.airport.z); this.roadD = new Uint8Array(W * W).fill(255);
    R.paint(N, SIZE, 150, (i, j, side, d, y) => { const k = j * W + i, a = R.w + 6 + cs * 1.45, w = 1 - smooth(a, a + 92, d), af = A ? 1 - smooth(.94, .999, this.flatW(A, (i / N - .5) * SIZE, (j / N - .5) * SIZE)) : 1; H[k] = lerp(H[k], y, w * af); this.roadD[k] = Math.min(254, d); });
    R.P.forEach(p => { p.y = this.heightAt(p.x, p.z); }); const wide = 48, px = new Map();
    // texture cells sit half a step away from the height grid
    for (const p of R.P) { const u = Math.floor((p.x / SIZE + .5) * N), v = Math.floor((p.z / SIZE + .5) * N), r = Math.ceil(110 / cs); for (let j = Math.max(0, v - r); j <= Math.min(N - 1, v + r); j++) for (let i = Math.max(0, u - r); i <= Math.min(N - 1, u + r); i++) { const dx = ((i + .5) / N - .5) * SIZE - p.x, dz = ((j + .5) / N - .5) * SIZE - p.z, d = dx * dx + dz * dz, k = j * N + i, o = px.get(k); if (!o || d < o[0]) px.set(k, [d, -dx * p.tz + dz * p.tx]); } }
    for (const [k, [d, s]] of px) { const q = Math.sqrt(d); t[k * 4] = clamp(s / wide * .5 + .5) * 255; t[k * 4 + 1] = Math.min(255, q * 2); }
    const T = this.roadT = new THREE.DataTexture(t, N, N, THREE.RGBAFormat); T.magFilter = T.minFilter = THREE.LinearFilter; T.needsUpdate = true;
  }
  // rough distance to the road, for keeping trees off it
  roadAt(x, z) { if (!this.roadD) return 255; const N = this.N, i = Math.round((x / SIZE + .5) * N), j = Math.round((z / SIZE + .5) * N); return i < 0 || j < 0 || i > N || j > N ? 255 : this.roadD[j * (N + 1) + i]; }
  heightAt(x, z) {
    const N = this.N, W = N + 1, u = (x / SIZE + .5) * N, v = (z / SIZE + .5) * N; if (u < 0 || v < 0 || u >= N || v >= N) return Math.min(this.z.height(x, z), 400);
    const i = u | 0, j = v | 0, fx = u - i, fz = v - j, H = this.H, k = j * W + i; return (H[k] * (1 - fx) + H[k + 1] * fx) * (1 - fz) + (H[k + W] * (1 - fx) + H[k + W + 1] * fx) * fz;
  }
  slopeAt(x, z) { const e = 14; return Math.hypot(this.heightAt(x + e, z) - this.heightAt(x - e, z), this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e); }
  material() {
    const z = this.z, G = z.grid || {}, U = this.U = { colT: { value: this.colT }, norT: { value: this.norT }, det: { value: detailTex() }, uS: { value: SIZE }, uT: { value: 0 }, uNight: { value: 0 }, uGrid: { value: new THREE.Vector4(G.B || 0, G.road || 16, Math.cos(G.ry || 0), Math.sin(G.ry || 0)) }, uBands: { value: z.bands || 0 }, uGrain: { value: z.grain ?? 1 }, uSnowR: { value: z.sparkle || 0 }, uCau: { value: z.under ? 1 : 0 }, roadT: { value: this.roadT || null }, uRoad: { value: new THREE.Vector4(this.road ? this.road.w : 0, z.dirt ? 1 : 0, 0, 0) }, uRoadC: { value: new THREE.Color(z.dirt || z.asph || '#4d5058') }, uRoadE: { value: new THREE.Color(z.edge || '#f4f1e6') }, uWet: WX.wet, uWhite: WX.white, uRain: WX.rain, pudT: WX.pud, uHor: this.sky.u.hor, uMid: this.sky.u.mid };
    const m = this.mat = new THREE.MeshLambertMaterial({ color: '#fff' }); m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform sampler2D colT,norT,det;uniform float uS,uT,uNight,uBands,uGrain,uSnowR,uCau;uniform vec4 uGrid,uRoad;uniform sampler2D roadT;uniform vec3 uRoadC,uRoadE,uHor,uMid;uniform float uWet,uWhite,uRain;uniform sampler2D pudT;vec3 gN,gE;float gRoad;')
        .replace('#include <map_fragment>', `vec2 q=vW.xz/uS+.5;vec4 tc=texture2D(colT,q);vec3 nt=texture2D(norT,q).xyz;gN=normalize(vec3(nt.x*2.-1.,max(nt.z,.05),nt.y*2.-1.));float cd=length(cameraPosition-vW);
float d1=texture2D(det,vW.xz/19.).r,d2=texture2D(det,vW.xz/93.).g,d3=texture2D(det,vW.xz/610.).g;float nr=1.-smoothstep(140.,900.,cd);
float dt=1.+((d1-.5)*.62*nr+(d2-.5)*.46+(d3-.5)*.34)*uGrain;vec3 gc=tc.rgb*dt;gc=mix(vec3(dot(gc,vec3(.3,.59,.11))),gc,.87)*1.1;float steep=1.-gN.y;
if(uBands>0.){float y=vW.y+(d3-.5)*34.+(d2-.5)*9.;float b=texture2D(det,vec2(y*.0062,.37)).r*.62+texture2D(det,vec2(y*.021,.71)).r*.38;gc*=mix(1.,.62+b*.86,smoothstep(.06,.34,steep)*uBands);gc=mix(gc,gc*vec3(1.12,.9,.8),smoothstep(.5,.7,b)*smoothstep(.1,.4,steep)*uBands);}
else gc*=1.-smoothstep(.2,.6,steep)*.16*texture2D(det,vec2(vW.y*.02,(vW.x+vW.z)*.004)).r;
gc+=uSnowR*smoothstep(.72,.9,d1)*nr*.18;if(uCau>0.){vec2 cq=vW.xz+vW.y*.4;float ca=texture2D(det,cq/173.+vec2(uT*.011,uT*.006)).g,cb=texture2D(det,cq/131.-vec2(uT*.009,uT*.012)).g;float ck=pow(clamp(1.-abs(ca+cb-1.)*7.,0.,1.),2.);gc+=vec3(.55,.75,.7)*ck*.42*(1.-smoothstep(500.,1400.,cd))*smoothstep(-160.,60.,vW.y);}gRoad=0.;gE=vec3(0.);float rm=0.,rut=0.;
if(uGrid.x>0.&&tc.a>.35){vec2 r=vec2(vW.x*uGrid.z-vW.z*uGrid.w,vW.x*uGrid.w+vW.z*uGrid.z);vec2 f=abs(fract(r/uGrid.x)-.5)*uGrid.x;vec2 e=uGrid.x*.5-f;float n=min(e.x,e.y),al=e.x<e.y?r.y:r.x,ot=max(e.x,e.y),aa=.15+cd*.0022,w=uGrid.y*.5;
 float rd=1.-smoothstep(w-aa,w+aa,n),wk=1.-smoothstep(w+4.-aa,w+4.+aa,n);gc=mix(gc,vec3(.44,.45,.46)*(.9+d1*.2),wk);vec3 as=vec3(.085,.09,.1)*(.8+d1*.45);float fd=1.-smoothstep(250.,900.,cd);
 float dash=step(.5,fract(al/9.))*(1.-smoothstep(.22,.22+aa,n))*step(w+3.,ot);float zb=step(.5,fract(n/1.6))*smoothstep(w+1.,w+1.5,ot)*(1.-smoothstep(w+4.,w+4.5,ot));as=mix(as,vec3(.9,.78,.35),dash*fd);as=mix(as,vec3(.75),zb*fd*.8);gc=mix(gc,as,rd);gRoad=rm=rd;rut=exp(-pow((abs(n-w*.5)-1.1)/.6,2.));}
if(uRoad.x>0.){vec4 rt=texture2D(roadT,q);if(rt.g<.36){float sd=(rt.r-.5)*96.,ad=abs(sd),w=uRoad.x,aa=.2+cd*.0024;float rd=1.-smoothstep(w-aa,w+aa,ad),sh=1.-smoothstep(w,w+9.+d2*5.,ad);
 gc=mix(gc,gc*.55+uRoadC*.4,sh*.7);vec3 as=uRoadC*(.8+d1*.42);float fd=1.-smoothstep(500.,2200.,cd);if(uRoad.y<.5){float e=smoothstep(w-1.9-aa,w-1.9+aa,ad)*(1.-smoothstep(w-.9-aa,w-.9+aa,ad));as=mix(as,uRoadE,e*fd*.9);}else{float r=exp(-pow((ad-w*.42)/1.7,2.));as*=1.-r*.2;as*=.82+.36*d2;}
 gc=mix(gc,as,rd);gRoad=max(gRoad,rd*.5*(1.-uRoad.y));rm=max(rm,rd);rut=exp(-pow((abs(ad-w*.48)-1.3)/.7,2.));}}
if(uWhite>0.){float sn=clamp(uWhite*1.5-(1.-d2)*.55,0.,1.)*(1.-smoothstep(.34,.66,steep))*smoothstep(-.6,.9,vW.y);sn*=1.-rm*(.22+.6*rut*(.75+.5*d2));gc=mix(gc,vec3(.95,.975,1.)*(.95+.1*d3+(d1-.5)*.09*nr),sn);}
if(uWet>0.){vec3 vd=normalize(cameraPosition-vW);float fr=pow(1.-max(dot(vd,gN),0.),3.),pm=0.;gc*=1.-uWet*(.15+.16*rm);vec2 cc=floor(vW.xz/38.);vec4 ph=texture2D(pudT,(cc+.5)/64.);
 if(ph.w>.42&&cd<900.){float pr=(3.4+ph.z*5.)*smoothstep(.12,.95,uWet),pd=length(vW.xz-(cc+.3+ph.xy*.4)*38.)+(d1-.5)*1.6+(d2-.5)*4.;pm=(1.-smoothstep(pr-.35-cd*.002,pr+.2+cd*.004,pd))*(1.-smoothstep(.007,.013,steep))*smoothstep(.4,.8,vW.y)*(1.-smoothstep(600.,900.,cd));}
 float rg=0.;if(uRain>0.&&cd<120.){vec2 rc=vW.xz/1.5;vec4 rh=texture2D(pudT,(floor(rc)+.5)/64.);float ra=fract(uT*1.25+rh.x),rr=length(fract(rc)-.5-(rh.yz-.5)*.35);rg=(1.-smoothstep(0.,.07,abs(rr-ra*.34)))*(1.-ra)*uRain*(1.-smoothstep(50.,120.,cd));}
 vec3 sk=mix(uHor,uMid,clamp(1.6*vd.y,0.,1.));float rf=max(pm*(.3+.62*fr),rm*uWet*.4*fr*(1.-uRoad.y));gE=sk*rf+vec3(.75,.85,.95)*rg*max(pm*.4,rm*.1);gc=mix(gc,gc*.34,pm);gc*=1.-rf*.7;}
gRoad*=mix(.14,1.,smoothstep(120.,1500.,cd));
diffuseColor.rgb=gc;`)
        .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize((viewMatrix*vec4(gN,0.)).xyz);vec3 nonPerturbedNormal=normal;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.62,.25)*gRoad*uNight*.42+gE;');
    };
  }
  buildChunks() { const C = this.C = 14, cs = SIZE / C; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const x0 = (i / C - .5) * SIZE, z0 = (j / C - .5) * SIZE; this.chunks.push({ x0, z0, cx: x0 + cs / 2, cz: z0 + cs / 2, cs, lods: {}, cur: null }); } this.queue = []; for (const c of this.chunks) this.show(c, 8); }
  show(c, seg) { let m = c.lods[seg]; if (!m) { m = c.lods[seg] = new THREE.Mesh(this.chunkGeo(c, seg), this.mat); m.receiveShadow = true; m.matrixAutoUpdate = false; this.g.add(m); } if (c.cur && c.cur !== m) c.cur.visible = false; m.visible = true; c.cur = m; c.seg = seg; }
  chunkGeo(c, n) {
    const W = n + 3, p = new Float32Array(W * W * 3), idx = [], st = c.cs / n, skirt = 26 + 260 / n, L = (this.z.sites || []).filter(q => q.hx && !q.ry), flat = (x, z) => L.some(q => Math.abs(x - q.x) < q.hx + 12 && Math.abs(z - q.z) < q.hz + 12); let k = 0; // no skirts under the play mat, they could shine through
    for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) { const e = i < 0 || j < 0 || i > n || j > n, x = c.x0 + clamp(i, 0, n) * st, z = c.z0 + clamp(j, 0, n) * st, q = SIZE / 2 - .01; p[k++] = x; p[k++] = this.heightAt(clamp(x, -q, q), clamp(z, -q, q)) - (e && !flat(x, z) ? skirt : 0); p[k++] = z; }
    for (let j = 0; j < W - 1; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, b = a + 1, d = a + W, e = d + 1; (i + j) & 1 ? idx.push(a, d, b, b, d, e) : idx.push(a, d, e, a, e, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
  }
  buildApron() { // low-detail land beyond the playable square, so there is never an edge
    const n = 88, R = 26000, p = [], c = [], idx = [], o = [0, 0, 0, 0], col = new THREE.Color(), q = SIZE / 2 - 260;
    const ax = i => { const t = i / n * 2 - 1; return Math.sign(t) * (Math.abs(t) < .5 ? Math.abs(t) * 2 * (SIZE / 2) : SIZE / 2 + (R - SIZE / 2) * ((Math.abs(t) - .5) * 2) ** 1.4); };
    let any = false; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = ax(i), z = ax(j), h = this.z.height(x, z), e = 120, sl = 1 - 1 / Math.hypot(1, (this.z.height(x + e, z) - h) / e, (this.z.height(x, z + e) - h) / e), ins = Math.abs(x) < q && Math.abs(z) < q; if (h > -3) any = true; p.push(x, ins ? h - 160 : h, z); o[3] = 0; this.z.color(x, z, h, sl, o); col.setRGB(clamp(o[0] / 255), clamp(o[1] / 255), clamp(o[2] / 255), THREE.SRGBColorSpace); c.push(col.r, col.g, col.b); }
    if (!any) return; const w = n + 1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (i > n * .27 && i < n * .72 && j > n * .27 && j < n * .72) continue; const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, snowy(new THREE.MeshLambertMaterial({ vertexColors: true }))); m.frustumCulled = false; this.g.add(m);
  }
  buildWater() {
    const w = this.z.water || {}, s = this.sky.u, U = this.wu = { norT: { value: this.norT }, wv: { value: waveTex() }, det: { value: detailTex() }, uS: { value: SIZE }, t: { value: 0 }, deep: { value: new THREE.Color(w.deep || '#0b5fa5') }, shal: { value: new THREE.Color(w.shallow || '#2fd6cf') }, hor: s.hor, mid: s.mid, sunD: s.sunD, sunC: s.sunC, bright: { value: 1 }, fd: { value: .0001 }, fogC: { value: new THREE.Color() }, ice: { value: w.ice || 0 }, out: { value: w.outDeep ?? 1 } };
    const m = new THREE.ShaderMaterial({
      uniforms: U, vertexShader: 'varying vec3 vW;void main(){vec4 p=modelMatrix*vec4(position,1.);vW=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `varying vec3 vW;uniform sampler2D norT,wv,det;uniform float uS,t,bright,fd,ice,out_;uniform vec3 deep,shal,hor,mid,sunD,sunC,fogC;
void main(){vec2 p=vW.xz;vec3 V=cameraPosition-vW;float d=length(V);V/=d;float a=1.-smoothstep(300.,4200.,d);
vec2 n=(texture2D(wv,p/47.+vec2(t*.021,t*.013)).rg+texture2D(wv,p/19.-vec2(t*.03,-t*.017)).rg-1.)*.55*a+(texture2D(wv,p/310.+vec2(-t*.006,t*.004)).rg-.5)*.7;vec3 N=normalize(vec3(n.x*.34,1.,n.y*.34));
vec2 q=p/uS+.5;float in_=step(abs(q.x-.5),.499)*step(abs(q.y-.5),.499);float h=mix(-46.,texture2D(norT,q).a*64.-48.,in_);float dep=max(-h,0.);
vec3 c=mix(shal,deep,1.-exp(-dep*.105));c*=.86+.28*texture2D(det,p/900.+t*.001).g;c*=bright;
float f=.03+.62*pow(1.-max(dot(V,N),0.),4.5);vec3 R=reflect(-V,N);R.y=abs(R.y);vec3 sk=mix(hor,mid,clamp(R.y*2.2,0.,1.));c=mix(c,sk,f);
float sp=max(dot(R,sunD),0.);c+=sunC*(pow(sp,260.)*1.5+pow(sp,28.)*.11)*(.35+.65*a);
float fo=texture2D(det,p/33.+t*.012).r,w1=sin(dep*1.25-t*1.15+fo*4.);float foam=smoothstep(5.2,.2,dep)*smoothstep(.12,.75,w1*.5+.5)*smoothstep(.32,.62,fo)+smoothstep(1.5,.1,dep)*.55;foam*=in_;
float cap=smoothstep(.71,.8,texture2D(wv,p/61.+t*.012).b*.6+texture2D(det,p/140.-t*.01).r*.4)*a*.35;c=mix(c,vec3(.95,.99,1.)*(.35+.65*bright),clamp(foam*.85+cap,0.,1.));
if(ice>0.){float i1=texture2D(det,p/2300.).g+texture2D(det,p/420.).b*.35;float e=smoothstep(.66,.69,i1);vec3 ic=mix(vec3(.55,.8,.92),vec3(.93,.97,1.),smoothstep(.69,.74,i1))*(.3+.7*bright);c=mix(c,ic*(.92+.12*texture2D(det,p/90.).r),e*ice);}
float fg=1.-exp(-d*d*fd*fd);c=mix(c,fogC,fg);gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`.replace(',out_', '')
    });
    const g = new THREE.RingGeometry(.001, 34000, 64, 10).rotateX(-Math.PI / 2); this.water = new THREE.Mesh(g, m); this.water.frustumCulled = false; this.g.add(this.water);
  }
  update(cam, dt, cam2) {
    const U = this.U; U.uT.value += dt; U.uNight.value = this.sky.night; const sk = this.sky;
    if (this.wu) { const w = this.wu; w.t.value += dt; w.bright.value = lerp(1, .2, sk.p?.night ?? sk.night) * (1 - .42 * sk.dim); w.fd.value = sk.scene.fog.density; w.fogC.value.copy(sk.scene.fog.color); this.water.position.set(Math.round(cam.position.x / 50) * 50, 0, Math.round(cam.position.z / 50) * 50); }
    let built = 0; const Q = this.q.lod; for (const c of this.chunks) {
      const far = c1 => Math.hypot(Math.max(Math.abs(c1.position.x - c.cx) - c.cs / 2, 0), Math.max(Math.abs(c1.position.z - c.cz) - c.cs / 2, 0), c1.position.y * .7), d = cam2 ? Math.min(far(cam), far(cam2)) : far(cam); let seg = d < 700 * Q ? 64 : d < 2000 * Q ? 32 : d < 4600 * Q ? 16 : 8;
      if (seg !== c.seg) { if (seg < c.seg && d < (c.seg === 64 ? 850 : c.seg === 32 ? 2300 : 5000) * Q) continue; if (!c.lods[seg]) { if (built >= 2) continue; built++; } this.show(c, seg); }
    }
  }
  dispose() { this.g.traverse(o => { o.geometry?.dispose(); }); this.mat.dispose(); this.colT.dispose(); this.norT.dispose(); this.roadT?.dispose(); this.water?.material.dispose(); }
}
