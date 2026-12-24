// The game loop: screens, camera, player plane and wingmen.
import { THREE, clamp, lerp, damp, smooth, wrapAngle, TAU } from './util.js';
import { save, store, cloudStart } from './save.js';
import { planeById, makePlane, PLANES } from './planes.js';
import { flameUniforms } from './planebuilder.js';
import { Sky, TIMES } from './world/sky.js';
import { World, RADIUS } from './world/world.js';
import { SIZE } from './world/terrain.js';
import { ZONES, zoneById } from './world/zones.js';
import { Effects } from './effects.js';
import { Flight } from './flight.js';
import { Missions } from './missions.js';
import { Globe, Hangar, earthTex } from './stage.js';
import { UI, $, isOpen, possessive } from './ui.js';
import { input, readInput, onAction, setHold, setPlaying, bindStick, pollPad } from './input.js';
import { unlockAudio, applyAudio, startEngine, stopEngine, engineUpdate, sfx, playMusic, musicTick, say, hush, suspendAudio } from './audio.js';

const Q = { high: { grid: 1024, shadow: 2048, shadowR: 420, clouds: 46, trees: 1, treeShadow: true, lod: 1.2, parked: 4, traffic: 2, px: 2.6e6, pr: 2 }, mid: { grid: 768, shadow: 1024, shadowR: 230, clouds: 34, trees: .75, treeShadow: false, lod: 1, parked: 3, traffic: 2, px: 2.0e6, pr: 2 }, low: { grid: 512, shadow: 1024, shadowR: 130, clouds: 20, trees: .45, treeShadow: false, lod: .75, parked: 2, traffic: 1, px: 1.0e6, pr: 1.5 } };
const canvas = $('#c'), url = new URLSearchParams(location.search); let R;
try { R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false }); } catch { $('#sorry').innerHTML = '<p>This device could not start the 3D view.<br>Try updating the browser, or turn on hardware acceleration in its settings.</p>'; $('#sorry').classList.add('on'); throw new Error('no webgl'); }
const gpu = (() => { try { const g = R.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; } catch { return ''; } })();
const touch = matchMedia('(pointer:coarse)').matches, small = Math.min(innerWidth, innerHeight) < 500;
const autoQ = () => /swiftshader|llvmpipe|basic render|softpipe/i.test(gpu) ? 'low' : touch ? (small ? 'low' : 'mid') : /intel|uhd|iris|mali|adreno/i.test(gpu) && !/arc/i.test(gpu) ? 'mid' : 'high';
const quality = () => Q[url.get('q') || (save.quality === 'auto' ? autoQ() : save.quality)] || Q.mid;
let q = quality(); R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.info.autoReset = true;
let W = 1, H = 1, prK = 1; const cam = new THREE.PerspectiveCamera(62, 1, 2.5, 34000);
function size() { W = innerWidth; H = innerHeight; const pr = Math.min(devicePixelRatio || 1, q.pr, Math.sqrt(q.px / (W * H))) * prK; R.setPixelRatio(Math.max(.5, pr)); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }
addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 250));

/* ---------- scenes ---------- */
const scene = new THREE.Scene(); let sky = new Sky(scene, R, q); const fx = new Effects(scene), flight = new Flight();
const envTex = (() => { const s = new THREE.Scene(), a = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){vec3 d=normalize(p);vec3 c=mix(vec3(.30,.42,.55),vec3(.45,.72,1.05),smoothstep(-.1,.5,d.y));c+=vec3(3.2,3.,2.7)*smoothstep(.86,.9,dot(d,normalize(vec3(-.5,.8,.4))));c+=vec3(1.4,1.7,2.)*smoothstep(.08,.0,abs(d.y-.33))*smoothstep(.2,.9,abs(d.x));gl_FragColor=vec4(c,1.);}' })); s.add(a); const p = new THREE.PMREMGenerator(R); return () => p.fromScene(s, .02).texture; })();
const env = envTex(), globe = new Globe(env), hangar = new Hangar(env);
let world = null, player = null, buddies = [], state = 'boot', prev = 'title', time = 'day', camMode = 0, smokeOn = false, budOn = false, tNow = 0, flyT = 0, airT = 0, busy = false;

/* ---------- screens ---------- */
const ui = new UI({
  unlock: unlockAudio, go, back, action, hold: (k, v) => setHold(k, v), resume, game(m) { ui.close(true); state = 'fly'; missions.setMode(m); suspend(false); }, zone: z => globe.select(z), preview() { const d = planeById(save.plane); hangar.show(d); return hangar.pl; },
  pickPlane() { const d = planeById(save.plane); if (!isOpen(d)) { sfx.no(); say(`You need ${d.unlock} stars to fly this one. Keep collecting!`, true); return; } if (from === 'fly') swapPlane(); else go('map'); }, pickZone() { from = null; start(ui.z); }, travel(z) { start(z, { gate: true }); }, quality() { q = quality(); size(); needRebuild = true; }, renamed() { if (player && player.nm !== save.name) needPlane = true; }
});
const missions = new Missions(scene, fx, ui); let from = null, needRebuild = false, needPlane = false;
const suspend = s => { if (s) engineUpdate(0, 0, 0); };
let newer = false; function freshen() { if (newer && state === 'title' && !ui.modal) setTimeout(() => { if (state === 'title' && !ui.modal) location.reload(); }, 500); } // a new version is saved: switch to it, but never in the middle of a flight
navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'new version') { newer = true; freshen(); } });
function go(s) { if (state === 'fly' || state === 'pause') { from = 'fly'; stopEngine(); hush(); } prev = state; state = s; ui.show(s); if (s === 'title') { from = null; globe.select(null); freshen(); } if (s === 'hangar') say('Pick your plane!', true); if (s === 'map') { globe.setPlane(planeById(save.plane)); say('Where do you want to fly?', true); } if (s !== 'fly') playMusic('menu'); }
function back() { if (from === 'fly' && world) { from = null; needPlane ? swapPlane() : enter(); return; } if (state === 'map') go('hangar'); else go('title'); }
function enter() { state = 'fly'; from = null; ui.show('fly'); playMusic(world.zone.music); startEngine(player.def.snd); }
function resume() { ui.close(true); if (needRebuild || needPlane) { const z = world.zone.id; if (needRebuild) return start(z); swapPlane(); } state = 'fly'; startEngine(player.def.snd); }
function pause() { if (state !== 'fly') return; state = 'pause'; setHold('boost', false); setHold('slow', false); stopEngine(); ui.games(world.zone, missions.mode); ui.open('pause'); }
function setPlayer(def) {
  if (player) { scene.remove(player.group); } player = makePlane(def, { paint: save.paint[def.id] || 0, name: save.name }); player.nm = save.name; scene.add(player.group); player.roll = new THREE.Group(); prep(player); flight.setPlane(player);  needPlane = false; ringSpin = 0; makeBuddies();
}
function prep(p) { p.gearK = 0; if (p.gear) p.gear.userData.y = p.gear.position.y; p.sw = 0; p.fl = 0; }
let ringSpin = 0;
function makeBuddies() { for (const b of buddies) scene.remove(b.group); buddies = []; if (!budOn || !player) return; const n = q.parked > 2 ? 2 : 1; for (let i = 0; i < n; i++) { const b = makePlane(player.def, { paint: [5, 7][i], name: ['Maverick', 'Sunny'][i] }); prep(b); if (b.gear) b.gear.visible = false; b.s = i ? 1 : -1; b.pos = flight.pos.clone().addScaledVector(flight.fwd, -120); b.h = flight.h; b.p = b.r = 0; scene.add(b.group); buddies.push(b); } }
function swapPlane() { setPlayer(planeById(save.plane)); if (flight.state === 'ground' || (flight.pos.y - world.ground(flight.pos.x, flight.pos.z) < 60)) { if (world.airport) flight.onRunway(world); } else { const f = flight; f.inAir(f.pos.x, f.pos.y, f.pos.z, f.h); } snapCam(); enter(); say(`${planeById(save.plane).name}! Ready for takeoff!`, true); }
const wait = ms => new Promise(r => setTimeout(r, ms));
async function start(id, { gate } = {}) {
  if (busy) return; busy = true; const z = zoneById(id), def = planeById(isOpen(planeById(save.plane)) ? save.plane : 'b747'), t0 = performance.now(); if (gate) { ui.flash(true); await wait(220); } state = 'load'; save.zone = id; store(); stopEngine(); ui.clearHud(); ui.loading(z, def); ui.flash(false); playMusic(z.music); say(`Next stop, ${z.name}! ${z.fact}`, true); await wait(60);
  if (world) { world.dispose(); world = null; } if (needRebuild) { needRebuild = false; sky.dispose?.(); sky = resky(); } fx.clear(); time = z.time; sky.apply(time, z); world = new World(scene, sky, z, q); world.fx = fx; world.earthTex = earthTex(); await world.build(p => ui.progress(p * .9)); setPlayer(def);
  if (world.airport && !gate) flight.onRunway(world); else { const a = Math.random() * .6 - .3, R0 = gate ? 3400 : 1200, p = z.path[0], x = gate ? Math.sin(a) * R0 : p[0], zz = gate ? Math.cos(a) * R0 : p[1] + 500; flight.inAir(x, Math.max(world.ground(x, zz) + 260, 380), zz, gate ? Math.atan2(x, zz) : 0); } flight.spaced = z.space;
  missions.leaving = false; missions.load(world, flight); buildMini(); makeBuddies(); snapCam(); fx.update(.001, H, 62); world.update(.016, cam, flight.pos); sky.update(cam, flight.pos, .016); ui.progress(.95); await wait(20);
  size(); try { await Promise.race([R.compileAsync(scene, cam), wait(4000)]); } catch { } const hd = cam.quaternion.clone(); for (let i = 0; i < 4; i++) { cam.rotation.set(0, i * Math.PI / 2, 0); R.render(scene, cam); if (i % 2) await wait(0); } cam.quaternion.copy(hd);
  ui.progress(1); const left = (url.has('fast') ? 0 : 2600) - (performance.now() - t0); if (left > 0) await wait(left); busy = false; save.flights++; save.zones[id] = 1; store(); flyT = airT = 0; hintK = -1; sonic = 0; state = 'fly'; ui.show('fly'); ui.skyIcon(next(time)); $('#b-sky').style.display = z.lockTime ? 'none' : ''; ui.stars(save.stars); startEngine(def.snd); slowF = 0; frames = 0; ui.toast(z.name, z.place, 2600); if (gate) say(`Welcome to ${z.name}!`, true); intro = world.airport && !gate ? 2.7 : 0;
}
function resky() { scene.children.filter(o => o.isLight || o === sky.dome || o === sky.clouds || o === sky.sun.target).forEach(o => scene.remove(o)); sky.sun.shadow.map?.dispose(); return new Sky(scene, R, q); }

/* ---------- buttons ---------- */
const next = t => ({ day: 'sunset', sunset: 'night', night: 'day' })[t] || 'day';
let sonic = 0, lastTrick = 0;
function action(a) {
  if (state === 'pause') { if (a === 'pause' && ui.modal === 'pause') resume(); return; } if (state !== 'fly') return;
  if (a === 'pause' || a === 'games' || a === 'map' || a === 'hangar') { sfx.tap(); if (a === 'map' || a === 'hangar') { go(a); return; } pause(); }
  if (a === 'camera') { camMode = (camMode + 1) % 3; sfx.camera(); ui.cockpit(camMode === 2); }
  if (a === 'smoke') { smokeOn = !smokeOn; sfx.tap(); $('#b-smoke').classList.toggle('on', smokeOn); }
  if (a === 'sky') { if (world.zone.lockTime) { sfx.no(); return; } time = next(time); sky.apply(time, world.zone); ui.skyIcon(next(time)); sfx.find(); say(TIMES[time].name); }
  if (a === 'buddies') { budOn = !budOn; $('#b-bud').classList.toggle('on', budOn); makeBuddies(); sfx.find(); say(budOn ? 'Your flying buddies are here!' : 'Bye bye, buddies!'); }
  if (a === 'trick') { if (flight.state === 'ground') { sfx.no(); return; } const k = flight.startTrick(input.x, input.y); if (k) { sfx.whoosh(); tricks++; } }
  if (a === 'action') { if (flight.state === 'ground') { sfx.horn(); return; } missions.fire(player.def.act, player); acts++; }
  if (a === 'land') { if (flight.state === 'auto') { flight.cancelLanding(); say('You have the controls, Captain!', true); } else if (flight.state === 'air' && canLand()) flight.startLanding(world); }
}
let tricks = 0, acts = 0; onAction(action); setPlaying(() => state === 'fly');
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.code === 'KeyG' && state === 'fly') return action('games'); if (state === 'fly') return; const d = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', Enter: 'ok', Space: 'ok', Escape: 'back', Backspace: 'back' }[e.code]; if (d && state !== 'load' && state !== 'boot') { e.preventDefault(); unlockAudio(); if (e.code === 'Escape' && ui.modal === 'pause') return; ui.nav(d); } });
const canLand = () => { const A = world?.airport; if (!A || flight.state !== 'air' || airT < 6) return false; return Math.hypot(A.x - flight.pos.x, A.z - flight.pos.z) < 5200 && missions.mode === 'explore'; };
flight.ev = (n, a) => {
  const p = flight.pos; if (n === 'takeoff') { airT = 0; sfx.whoosh(); if (save.flights < 4) say('Up, up and away!', true); }
  if (n === 'touch') { sfx.chirp(); for (const s of [-1, 1]) fx.dust(V.set(p.x + Math.cos(flight.h) * s * 3, p.y - flight.belly + 1, p.z - Math.sin(flight.h) * s * 3), '#eeeeee', .7); landed = airT > 8; }
  if (n === 'stopped' && landed) { landed = false; missions.award(3); sfx.win(); setTimeout(() => sfx.cheer(), 500); ui.toast('Perfect landing!', 'You earned 3 stars'); say(`Perfect landing, Captain ${save.name}!`, true); for (let i = 0; i < 4; i++) setTimeout(() => fx.confetti(V.copy(p).setY(p.y + 14), 60, 34), i * 260); hintK = -1; flyT = 0; }
  if (n === 'bounce') { if (a === 'water') { fx.splash(V.copy(p).setY(1), player.size / 14); sfx.splash(); } else { fx.dust(V.copy(p).setY(p.y - flight.belly), world.zone.id === 'northpole' || world.zone.id === 'everest' ? '#ffffff' : world.zone.space ? '#b9bcc6' : '#d8c39a', 1.4); sfx.boing(); } }
  if (n === 'bonk') { sfx.boing(); fx.sparkle(p, '#fff3b0', 26, 40); shake = .5; }
  if (n === 'trick') { missions.award(1); ui.toast(a === 'loop' ? 'Loop the loop!' : 'Barrel roll!', '', 1300); fx.sparkle(p, '#ffe27a', 26, 46); }
  if (n === 'edge') { ui.toast('Turning back', 'Use the map to fly to a new place', 2600); say('This is the edge of the map. Let’s turn around!'); }
  if (n === 'space') { ui.toast('Off to space!', '', 2400); say('We are flying so high, we are going to the Moon!', true); setTimeout(() => start('moon', { gate: true }), 1900); }
  if (n === 'autoland') { sfx.find(); say('I will help you land. Hold on!', true); }
};
let landed = false, shake = 0;

/* ---------- camera ---------- */
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), cP = new THREE.Vector3(), cL = new THREE.Vector3(); let cH = 0, cPt = 0, cB = 0, intro = 0, lookX = 0, lookY = 0, lookOn = false, cD = 30, cU = 8;
function snapCam() { cH = flight.h; cPt = 0; cD = camD(); cU = camU(); camera(0, true); }
const camD = () => player.size * (camMode ? 2.4 : 1.2) + (camMode ? 26 : 7), camU = () => player.size * (camMode ? .7 : .46) + 3;
function camera(dt, snap) {
  const f = flight, S = player.size, bk = f.boostK; f.dirty();
  if (camMode === 2 && !intro) { const r = f.r + (f.trick?.k === 'roll' ? f.trick.a : 0); cam.rotation.set(f.pt() - .03, f.h, r, 'YXZ'); V.set(0, S * .1 + .6, -S * .42).applyQuaternion(cam.quaternion); cam.position.copy(f.pos).add(V); fov(70 + bk * 14, dt); if (lookX || lookY) { cam.rotateY(-lookX); cam.rotateX(-lookY); } return; }
  cH = snap ? f.h : wrapAngle(cH + wrapAngle(f.h - cH) * (1 - Math.exp(-(3.1 + f.def.turn * .6) * dt))); cPt = snap ? f.p : damp(cPt, f.p, 2.6, dt); cD = snap ? camD() : damp(cD, camD() * (1 + bk * .16), 2.6, dt); cU = snap ? camU() : damp(cU, camU(), 3, dt); cB = snap ? 0 : damp(cB, f.r * .16, 3, dt);
  const yaw = cH - lookX, pt = clamp(cPt * .72 - lookY, -1.2, 1.2), cp = Math.cos(pt); V.set(Math.sin(yaw) * cp, -Math.sin(pt), Math.cos(yaw) * cp); cP.copy(f.pos).addScaledVector(V, cD); cP.y += cU * cp; if (f.state === 'ground') cP.y += S * .08;
  if (intro > 0) { intro -= dt; const u = smooth(0, 1, clamp(intro / 2.7)), a = f.h + Math.PI * u * .86 + .001, D = lerp(cD, S * 1.7 + 6, u); cP.set(f.pos.x + Math.sin(a) * D, f.pos.y + lerp(cU, S * .16 + 1, u), f.pos.z + Math.cos(a) * D); if (intro <= 0) intro = 0; }
  const g = world.ground(cP.x, cP.z) + 4; if (cP.y < g) cP.y = g; const h = world.hit(cP, 5); if (h && !intro) { const k = h.b.y1 + 9; if (k - cP.y < 60) cP.y = k; else cP.lerp(f.pos, .45); }
  cL.copy(f.pos); cL.y += S * .15 + (f.trick?.k === 'loop' ? 0 : 0); V2.set(-Math.sin(cH) * Math.cos(cPt), Math.sin(cPt), -Math.cos(cH) * Math.cos(cPt)); if (!intro) cL.addScaledVector(V2, S * 1.1 * (Math.abs(lookX) > .05 ? .2 : 1)); cam.up.set(0, 1, 0); cam.position.copy(cP); if (shake > 0) { shake -= dt; const k = shake * 2.4; cam.position.x += Math.sin(tNow * 61) * k; cam.position.y += Math.cos(tNow * 53) * k; } else if (bk > .6) { cam.position.y += Math.sin(tNow * 47) * .09 * bk; }
  cam.lookAt(cL); cam.rotateZ(cB); fov(62 + bk * 15, dt);
}
function fov(v, dt) { const asp = W / H, base = asp < 1 ? v + 14 : v; if (!dt) cam.fov = base; else cam.fov = damp(cam.fov, base, 3, dt); cam.updateProjectionMatrix(); }
{ const l = $('#look'); let id = null, x0, y0; l.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; lookOn = true; try { l.setPointerCapture(id); } catch { } }); l.addEventListener('pointermove', e => { if (e.pointerId === id) { lookX = clamp((e.clientX - x0) / W * 7, -3, 3); lookY = clamp((e.clientY - y0) / H * 2.2, -.9, .7); } }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) l.addEventListener(k, e => { if (e.pointerId === id) { id = null; lookOn = false; } }); }
{ let id = null, x = 0; canvas.addEventListener('pointerdown', e => { if (state !== 'hangar') return; id = e.pointerId; x = e.clientX; }); addEventListener('pointermove', e => { if (e.pointerId === id) { hangar.drag(e.clientX - x); x = e.clientX; } }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => { if (e.pointerId === id) id = null; }); }
bindStick($('#stick'), $('#s-base'), $('#s-knob'));

/* ---------- drawing the planes ---------- */
const UPV = new THREE.Vector3(), rainbow = ['#ff4d6d', '#ff8a1f', '#ffd23c', '#31c46b', '#35a7ff', '#8a5cff']; let trailT = 0, smT = 0, smI = 0;
function pose(p, pos, pt, h, r, dt, v01, boost, air) {
  p.group.position.copy(pos); p.group.rotation.set(pt, h, r, 'YXZ'); for (const s of p.spin) { const k = air ? .55 + v01 * .6 : .25 + v01; s.o.rotation[s.ax] += s.v * k * dt; if (s.disc) { const f = clamp(k * 1.6); s.disc.visible = true; s.disc.material.opacity = f * .8; if (s.blades) s.blades.visible = k < .8 || camMode !== 2; } }
  if (p.gear) { p.gearK = damp(p.gearK, air ? 1 : 0, 2.2, dt); p.gear.position.y = p.gear.userData.y + p.gearK * p.size / p.scale * .13; p.gear.visible = p.gearK < .9; }
  p.sw = damp(p.sw, clamp(v01 * 1.1 - .5 + boost), 1.6, dt); p.sweep.forEach((o, i) => { o.rotation.y = (i ? 1 : -1) * p.sw * .72; }); p.fl += dt * (3 + boost * 4 + (v01 < .7 ? 2 : 0)); const fa = Math.sin(p.fl) * (.46 - boost * .15); p.flap.forEach((o, i) => { o.rotation.z = (i ? -1 : 1) * fa; }); if (p.flap.length) p.inner.position.y = -Math.sin(p.fl) * .5; p.tick?.(tNow);
  for (const f of p.flames) { const b = f.userData.r, on = air || v01 > .02 ? .16 + boost * 1 : 0; f.visible = on > .02 && (boost > .04 || p.def.snd === 'fighter' || p.def.snd === 'rocket'); f.scale.set(b, b, b * (3 + 11 * boost) * (.9 + Math.random() * .2)); } const nt = sky.night; p.lights.forEach((l, i) => { l.visible = nt > .2 || i > 1; if (i > 1) l.material.opacity = (tNow * 1.1 + i * .5) % 1 < .12 ? 1 : 0; else l.material.opacity = .9; });
}
function trails(dt) {
  const f = flight, p = player, bk = f.boostK, g = p.root; g.updateWorldMatrix(true, false); trailT -= dt; const push = trailT <= 0; if (push) trailT = .028; UPV.set(0, 1, 0).applyQuaternion(p.group.quaternion); const turn = Math.abs(f.r) > .8 || f.trick ? .55 : 0, k = f.state === 'ground' ? 0 : Math.max(bk * .75, turn);
  fx.r.forEach((r, i) => { const t = p.tips[i]; if (!t) { r.u.k.value = 0; return; } V.copy(t).applyMatrix4(g.matrixWorld); r.push(V, UPV, .1 + p.size * .007, push); r.u.k.value = damp(r.u.k.value, k * .8, 5, dt); });
  if (smokeOn && f.state !== 'ground' && f.v > 8) { smT += f.v * dt; const sp = Math.max(3.5, p.size * .13); while (smT > sp) { smT -= sp; V.copy(f.pos).addScaledVector(f.fwd, -p.size * .46 - smT); fx.puff(V, (Math.random() - .5) * 2, (Math.random() - .5) * 2, (Math.random() - .5) * 2, 5.5, p.size * .3, p.size * .95, rainbow[(smI++ >> 2) % 6], 1); } } else if (bk > .5 && p.def.id === 'dragon') fx.puff(V.copy(f.pos).addScaledVector(f.fwd, -p.size * .4), 0, 0, 0, 1.4, 5, 1, rainbow[smI++ % 6], .9, true);
  if (p.def.id === 'sleigh' && Math.random() < dt * 50) fx.puff(V.copy(f.pos).addScaledVector(f.fwd, -p.size * .3).add(V2.set((Math.random() - .5) * 6, (Math.random() - .5) * 3, (Math.random() - .5) * 6)), 0, -2, 0, 1.8, 3.4, .4, Math.random() < .5 ? '#ffe27a' : '#ffffff', 1, true);
  if (f.pos.y < 26 && world.zone.water !== false && f.state === 'air' && world.h(f.pos.x, f.pos.z) < 0 && Math.random() < dt * 40) fx.puff(V.copy(f.pos).setY(1).addScaledVector(f.fwd, -p.size * .4), (Math.random() - .5) * 26, 9, (Math.random() - .5) * 26, .9, 3, 11, '#ffffff', .6, false, 16);
  const D = p.def; if ((D.snd === 'fighter' || D.id === 'concorde' || D.snd === 'rocket') && f.state === 'air') { if (bk > .9 && f.v > D.spd * 1.72) { if (!sonic) { sonic = 1; sfx.boom(); shake = .35; ui.toast('Sonic boom!', '', 1400); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; V2.set(Math.cos(a), Math.sin(a), 0).applyQuaternion(p.group.quaternion); fx.puff(V.copy(f.pos).addScaledVector(V2, p.size * .35), f.vel.x * .55 + V2.x * 60, f.vel.y * .55 + V2.y * 60, f.vel.z * .55 + V2.z * 60, .75, 7, 24, '#ffffff', .75, false, 0, false, 1.2); } } } else if (bk < .3) sonic = 0; }
}
function fly2(dt) { for (const b of buddies) { const S = player.size, o = V.set(b.s * S * 1.22, S * .1 + (b.s > 0 ? S * .08 : 0), -S * .55).applyAxisAngle(V2.set(0, 1, 0), flight.h).add(flight.pos); if (flight.state === 'ground') o.y = Math.max(o.y, flight.pos.y + 26); const g = world.ground(o.x, o.z) + S * .4 + 8; if (o.y < g) o.y = g; V3.copy(o).sub(b.pos); const k = 1 - Math.exp(-(flight.boostK > .3 ? 5 : 3.4) * dt); b.pos.addScaledVector(V3, k); if (dt > 0) b.pos.addScaledVector(flight.vel, dt * (1 - k) * .86); b.h = wrapAngle(b.h + wrapAngle(flight.h - b.h) * (1 - Math.exp(-4 * dt))); b.p = damp(b.p, flight.p, 4, dt); b.r = damp(b.r, flight.r + Math.sin(tNow * 1.3 + b.s) * .06, 3.2, dt); b.tr = flight.trick?.k === 'roll' ? flight.trick.a : 0; pose(b, b.pos, b.p, b.h, b.r + b.tr, dt, 1, flight.boostK, true); } }

/* ---------- heads-up display ---------- */
const mc = $('#mini').getContext('2d'); let mapImg = null, hudT = 0;
function buildMini() { const n = 512, T = world.terrain, N = T.N, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), d = g.createImageData(n, n), k = N / n, wet = world.zone.water !== false; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = (Math.floor(y * k) * N + Math.floor(x * k)) * 4, o = (y * n + x) * 4, h = world.h((x / n - .5) * SIZE, (y / n - .5) * SIZE); if (wet && h < 0) { const s = clamp(-h / 40); d.data[o] = lerp(94, 32, s); d.data[o + 1] = lerp(205, 130, s); d.data[o + 2] = lerp(232, 208, s); } else { const b = 1.22; d.data[o] = Math.min(255, T.colData[a] * b); d.data[o + 1] = Math.min(255, T.colData[a + 1] * b); d.data[o + 2] = Math.min(255, T.colData[a + 2] * b); } d.data[o + 3] = 255; } g.putImageData(d, 0, 0); mapImg = c; }
function mini() {
  const s = 300, c = mc, f = flight, k = s / 5600; c.save(); c.fillStyle = world.zone.water === false ? '#7d8596' : '#2b86d3'; c.fillRect(0, 0, s, s); c.translate(s / 2, s / 2 + 20); c.rotate(f.h); c.drawImage(mapImg, (-SIZE / 2 - f.pos.x) * k, (-SIZE / 2 - f.pos.z) * k, SIZE * k, SIZE * k); const P = (x, z) => { let X = (x - f.pos.x) * k, Y = (z - f.pos.z) * k; const l = Math.hypot(X, Y), m = 118; if (l > m) { X *= m / l; Y *= m / l; } return [X, Y]; };
  if (world.airport) { const A = world.airport; c.save(); c.translate((A.x - f.pos.x) * k, (A.z - f.pos.z) * k); c.rotate(-A.ry); c.fillStyle = '#333c4c'; c.fillRect(-5, -A.L * k, 10, A.L * 2 * k); c.fillStyle = '#fff'; c.fillRect(-1, -A.L * k * .9, 2, A.L * k * 1.8); c.restore(); }
  for (const w of world.spots) { const [x, y] = P(w.x, w.z), g = save.found[w.id]; c.beginPath(); c.arc(x, y, g ? 6 : 9, 0, TAU); c.fillStyle = g ? '#ffffff' : '#ffd12e'; c.fill(); c.lineWidth = 3.5; c.strokeStyle = '#0b2a6b'; c.stroke(); } if (missions.mode !== 'explore') { const L = missions.rings ? missions.rings.filter(r => r.on).map(r => r.p) : (missions.bal || missions.tg || []).filter(b => b.on).map(b => b.p || b.m.position); L.forEach((p, i) => { const [x, y] = P(p.x, p.z); c.beginPath(); c.arc(x, y, i ? 7 : 11, 0, TAU); c.fillStyle = '#ff5648'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke(); }); }
  for (const g of missions.gates) { const [x, y] = P(g.p.x, g.p.z); c.beginPath(); c.arc(x, y, 9, 0, TAU); c.lineWidth = 6; c.strokeStyle = '#b06cff'; c.stroke(); } c.restore(); c.save(); c.translate(s / 2, s / 2 + 20); c.beginPath(); c.moveTo(0, -22); c.lineTo(16, 17); c.lineTo(0, 8); c.lineTo(-16, 17); c.closePath(); c.fillStyle = '#ff5648'; c.fill(); c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.stroke(); c.restore();
}
const MPH = { airliner: 5, fighter: 5.5, military: 6, cargo: 5, prop: 2.6, heli: 2.4, fun: 6 };
function goalArrow() { const g = flight.state === 'ground' ? null : missions.goal(); if (!g || intro) return ui.arrow(0, 0, 0, 0, false); const d = V3.copy(g).distanceTo(flight.pos); V.copy(g); if (missions.mode === 'explore') V.y += 30; V.project(cam); const bh = V2.copy(g).sub(cam.position).dot(cam.getWorldDirection(new THREE.Vector3())) < 0; let x = V.x, y = V.y; if (bh) { x = -x; y = -Math.abs(y); } const ex = 1 - 120 / W * 1.4, ey = 1 - 150 / H * 1.5, m = Math.max(Math.abs(x) / ex, Math.abs(y) / ey); if (bh || m > 1) { const a = Math.atan2(x * W, y * H); const L = 1 / Math.max(Math.abs(Math.sin(a)) / (ex * W), Math.abs(Math.cos(a)) / (ey * H)); x = Math.sin(a) * L / W; y = Math.cos(a) * L / H; const kx = clamp(x, -ex * .8, ex * .8); ui.arrow((kx * .5 + .5) * W, Math.min((.5 - y * .5) * H, H - 235), a, d, true); } else ui.arrow((x * .5 + .5) * W, (.5 - y * .5) * H - 52 - Math.sin(tNow * 4) * 5, Math.PI, d, d > 240); }
let hintK = -1; const key = (t, k) => input.kind === 'keys' ? k : input.kind === 'pad' ? k.replace('SPACE', 'A').replace(/\b[RFL]\b/, m => ({ R: 'X', F: 'B', L: 'RB' })[m]) : t;
function hints(I) { // teach one thing at a time
  if (ui.busy) return;
  const f = flight, T = flyT, set = (n, t) => { if (hintK === n) return; hintK = n; ui.hint(t); }; if (f.state === 'ground') { ui.pulse('#b-boost', f.v < 20); if (f.v < 4 && T > 2.4) set(0, key('Hold the GO button to take off!', 'Hold SPACE to take off!')); else if (f.v > 26) set(-2, ''); return; } ui.pulse('#b-boost', false); if (save.flights > 3 || missions.mode !== 'explore') { if (hintK !== -2) set(-2, ''); return; }
  if (airT < 3) set(-2, ''); else if (airT < 10) set(1, key('Slide the stick to steer!', 'Use the arrow keys to steer!')); else if (airT < 15) set(-2, ''); else if (airT < 24 && !tricks) set(2, key('Tap Trick to do a flip!', 'Press R to do a flip!')); else if (airT < 30) set(-2, ''); else if (airT < 40 && missions.goal()) set(3, 'Follow the yellow arrow to find something cool!'); else if (airT < 48) set(-2, ''); else if (airT < 56 && !acts) set(4, key('Tap the yellow button for a surprise!', 'Press F for a surprise!')); else set(-2, ''); }

/* ---------- the loop ---------- */
function step(dt) {
  tNow += dt; const f = flight; flyT += dt; if (f.state !== 'ground') airT += dt; const I = readInput(dt); window.__game.bot?.(I); if (intro) { I.boost = I.go = false; I.x = I.y = 0; if (input.boost) intro = Math.min(intro, .4); } missions.help(I); const n = dt > .026 ? 2 : 1; for (let i = 0; i < n; i++) f.update(dt / n, I, world);
  if (!lookOn) { lookX = damp(lookX, 0, 4, dt); lookY = damp(lookY, 0, 4, dt); if (Math.abs(lookX) < .002) lookX = 0; if (Math.abs(lookY) < .002) lookY = 0; }
  const v01 = clamp(f.v / f.def.spd), roll = f.r + (f.trick?.k === 'roll' ? f.trick.a : 0) + (f.spinT > 0 ? Math.sin(f.spinT * 24) * f.spinT * .6 : 0); pose(player, f.pos, f.pt(), f.h, roll, dt, v01, f.boostK, f.state !== 'ground' && f.state !== 'auto' || (f.state === 'auto' && f.path.len - f.path.s > 700)); player.group.visible = !(camMode === 2 && !intro); fly2(dt); camera(dt); trails(dt); missions.update(dt, tNow, player); world.update(dt, cam, f.pos); sky.update(cam, f.pos, dt); const fu = flameUniforms(); fu.t.value = tNow; if (fu.k) fu.k.value = .5 + f.boostK * .5; fx.update(dt, R.domElement.height, cam.fov, LT.copy(sky.sun.color).multiplyScalar(.5).add(LT2.copy(sky.hemi.color).multiplyScalar(.5)).multiplyScalar(lerp(1.02, .5, sky.night)));
  engineUpdate(v01, f.boostK, f.state === 'ground' ? .7 : 1); goalArrow(); hints(I); ui.boostLabel(f.state === 'ground'); ui.setAct(missions.act(f.def.act)); ui.kind(input.kind); hudT -= dt; if (hudT <= 0) { hudT = .1; mini(); const h = Math.max(0, f.pos.y - (f.state === 'ground' ? f.pos.y : world.ground(f.pos.x, f.pos.z)) - f.belly); ui.gauges(Math.round(f.v * MPH[f.def.cat] / 5) * 5, Math.round(h * 3.28 * 4 / 50) * 50); ui.land(f.state === 'auto' || canLand(), f.state === 'auto'); if (camMode === 2) ui.dials(f.pt(), roll, f.v / f.def.spd / 2, h / 1500); }
  const rdy = missions.dropReady(); if (!!rdy !== wasReady) { wasReady = !!rdy; ui.pulse('#b-act', wasReady); if (wasReady) { ui.hint(world.zone.drops.kind === 'water' ? 'Drop the water now!' : 'Drop it now!'); hintK = -5; sfx.find(); } else ui.hint(''); }
}
const LT = new THREE.Color(), LT2 = new THREE.Color(); let wasReady = false, last = 0, slowF = 0, frames = 0, acc = 0;
function draw(dt) { if (state === 'title' || state === 'map') { globe.sel || state !== 'map' || globe.select(zoneById(ui.z || 'islands')); globe.update(dt, W, H); R.render(globe.scene, globe.cam); } else if (state === 'hangar') { hangar.update(dt, W, H); R.render(hangar.scene, hangar.cam); } else if ((state === 'fly' || state === 'pause') && world) { if (state === 'fly') step(dt); R.render(scene, cam); } }
function tune(ms) { // keep it smooth: lower the sharpness when a device struggles, raise it when there is room
  if (state !== 'fly') { frames = acc = 0; return; } if (ms > 250) return; acc += ms; if (++frames < 50) return; const a = acc / frames; frames = acc = 0; const o = prK; if (a > 23) prK = Math.max(.5, prK * .86); else if (a < 17.6 && prK < 1 && ++slowF > 5) { slowF = 0; prK = Math.min(1, prK * 1.08); } if (o !== prK) size(); }
let manual = false; function loop(t) { requestAnimationFrame(loop); if (manual) return; const ms = t - last; last = t; const dt = clamp(ms / 1000, .001, .05); pollPad(d => { if (state !== 'load' && state !== 'boot') { unlockAudio(); ui.nav(d); } }); draw(dt); tune(ms); }
setInterval(musicTick, 90); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (state === 'fly') pause(); hush(); suspendAudio(true); } else suspendAudio(false); });
for (const e of ['gesturestart', 'contextmenu', 'dragstart', 'selectstart']) document.addEventListener(e, x => { if (x.target.tagName !== 'INPUT') x.preventDefault(); }); document.addEventListener('touchmove', e => { if (e.touches.length > 1 || state === 'fly') e.preventDefault(); }, { passive: false }); document.addEventListener('dblclick', e => e.preventDefault());
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (state === 'fly') pause(); }); canvas.addEventListener('webglcontextrestored', () => { const t = envTex(); globe.scene.environment = hangar.scene.environment = t; if (world) { sky.pm = new THREE.PMREMGenerator(R); sky.apply(time, world.zone); } });

/* ---------- go! ---------- */
await document.fonts?.load?.('700 40px Fredoka').catch(() => { }); if (location.protocol === 'app:') { const b = $('#b-quit'); b.style.display = ''; b.addEventListener('click', () => window.close()); } size(); globe.setPlane(planeById(isOpen(planeById(save.plane)) ? save.plane : 'b747')); state = 'title'; ui.show('title'); playMusic('menu'); requestAnimationFrame(loop); freshen();
cloudStart(() => { ui.logo(); ui.stars(save.stars); if (state === 'hangar' || state === 'map') ui.show(state); });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || url.has('sw')) && !/claude/.test(location.hostname) && window === top) {
  const sw = navigator.serviceWorker; let asked = Date.now(); sw.register('sw.js').then(r => r.update()).catch(() => { });
  document.addEventListener('visibilitychange', () => { if (document.hidden || Date.now() - asked < 6e5) return; asked = Date.now(); sw.controller?.postMessage('check'); sw.getRegistration().then(r => r?.update()).catch(() => { }); }); // iPads keep the game asleep for days
}
window.__game = { get state() { return state; }, get world() { return world; }, get player() { return player; }, flight, missions, ui, input, cam, scene, sky, save, fx, R, start, go, action, setHold, ZONES, PLANES, THREE, step(n = 1, dt = 1 / 60) { manual = true; for (let i = 0; i < n; i++) { if (i < n - 1 && state === 'fly') step(dt); else draw(dt); } }, live() { manual = false; }, setTime(t) { time = t; sky.apply(t, world.zone); }, noIntro() { intro = 0; }, setCam(m) { camMode = m; ui.cockpit(m === 2); }, render(c) { R.render(scene, c || cam); } };
if (url.has('zone')) { if (url.has('plane')) save.plane = url.get('plane'); start(url.get('zone')); }
