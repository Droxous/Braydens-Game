// The "Build a track" screen: draw a road on the play mat with a finger, a mouse, keys or a controller, then drop tricks and toys on it.
import { THREE, clamp, damp } from './util.js';
import { Plan, surprise, TW, TH, TN, TILE, DIR } from './world/plan.js';
import { PIECES, TOYS, STYLES } from './world/track.js';
import { icon } from './icons.js';
import { save, store } from './save.js';
import { sfx, say } from './audio.js';
const $ = s => document.querySelector(s), V = new THREE.Vector3(), DN = new THREE.Vector3(), TABS = [['road', 'Road', 'road'], ['trick', 'Tricks', 'trick'], ['toy', 'Toys', 'blocks']], ORDER = [...Object.keys(PIECES), 'start', ...Object.keys(TOYS)];
const WHY = { bend: 'Put it on a straight road!', bridge: 'A bridge needs a long straight road!', ramp: 'That is where the bridge starts!', road: 'Toys go on the grass!' };
const cell = i => `background-position:${(i % 8) / 7 * 100}% ${Math.floor(i / 8) / 3 * 100}%`;

export class Builder {
  constructor(on) {
    this.on = on; this.cam = new THREE.PerspectiveCamera(38, 1, 2.5, 34000); this.tab = 'road'; this.pick = { trick: 'j', toy: 'A' }; this.rub = false; this.cur = 6 * TW + 5; this.kb = false; this.pen = false;
    $('#btabs').innerHTML = TABS.map(t => `<button data-t="${t[0]}"><i>${icon(t[2])}</i><span>${t[1]}</span></button>`).join(''); $('#btabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { sfx.tap(); this.show(b.dataset.t); } });
    $('#bitems').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.c) { this.change(() => { this.P.c = +b.dataset.c; return [...Array(TN).keys()].filter(i => this.P.r[i] && !this.P.p[i]); }); sfx.pop(); say(b.getAttribute('aria-label'), true); } else { this.pick[this.tab] = b.dataset.k; sfx.tap(); say(b.getAttribute('aria-label'), true); } this.rub = false; this.panel(); });
    const tap = (id, f) => $(id).addEventListener('click', f); tap('#b-b-back', () => { sfx.tap(); on.leave(); }); tap('#b-b-go', () => this.drive()); tap('#b-b-undo', () => this.undo()); tap('#b-b-rub', () => { sfx.tap(); this.rub = !this.rub; if (this.rub) say('Tap to take things away', true); this.panel(); }); tap('#b-b-dice', () => this.dice());
    let arm = 0; tap('#b-b-clear', () => { const s = $('#b-b-clear span'); if (this.P.empty) return sfx.no(); if (Date.now() - arm > 3500) { arm = Date.now(); s.textContent = 'Sure?'; sfx.tap(); setTimeout(() => { s.textContent = 'Clear'; }, 3500); return; } arm = 0; s.textContent = 'Clear'; sfx.splash(); this.change(() => { const c = this.P.c; this.P.clear(); this.P.c = c; this.show('road', true); return []; }); this.help(); });
    $('#bslots').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sfx.swipe(); this.t.slot(+b.dataset.n); store(); this.past = []; this.fresh(); this.panel(); say(`Track ${this.t.n + 1}`, true); this.help(); });
    // drawing
    const d = $('#draw'); let id = null; d.addEventListener('pointerdown', e => { if (id !== null) return; const c = this.at(e.clientX, e.clientY); this.kb = false; if (c < 0) return; id = e.pointerId; try { d.setPointerCapture(id); } catch { } e.preventDefault(); this.on.unlock(); this.begin(c); }); d.addEventListener('pointermove', e => { const c = this.at(e.clientX, e.clientY); if (e.pointerType === 'mouse') this.hov = c; if (e.pointerId === id && c >= 0) this.move(c); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) d.addEventListener(k, e => { if (e.pointerId === id) { id = null; this.end(); } }); d.addEventListener('pointerleave', () => { this.hov = -1; });
    const m = this.mark = new THREE.Mesh(new THREE.PlaneGeometry(TILE - 6, TILE - 6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff27a', transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -30 })); m.visible = false; m.renderOrder = 3;
  }
  get P() { return this.t.plan; }
  open(track, scene) { this.t = track; this.scene = scene; scene.add(this.mark); this.past = []; this.sweep = 1; this.hov = -1; this.rub = this.pen = this.kb = false; this.live = true; this.panel(); this.fresh(); this.show(this.tab, true); requestAnimationFrame(() => this.fit()); this.fit(); this.help(); }
  close() { if (!this.live) return; this.end(); this.live = false; this.mark.removeFromParent(); }
  help() { if (this.P.empty) this.hint('Draw a road with your finger!'); else { this.hint(''); if (!save.tracks.seen) { save.tracks.seen = 1; store(); say('Here is your race track! Draw more road, add tricks and toys, then tap Drive!', true); } } }
  hint(t) { const h = $('#bhint'); clearTimeout(this.ht); if (t) { h.textContent = t; h.classList.add('on'); say(t, true); this.ht = setTimeout(() => h.classList.remove('on'), 4200); } else h.classList.remove('on'); }
  /* ---------- the panel ---------- */
  show(t, quiet) { this.tab = t; this.rub = false; this.pen = false; if (!quiet) say({ road: 'Draw a road!', trick: 'Pick a trick, then tap the road!', toy: 'Pick a toy, then tap the grass!' }[t], true); this.panel(); $('#bitems').scrollLeft = 0; if (this.live) this.fit(); }
  items() { return this.tab === 'trick' ? [...Object.entries(PIECES).map(([k, v]) => [k, v.n]), ['start', 'Start']] : this.tab === 'toy' ? Object.entries(TOYS) : []; }
  panel() {
    for (const b of $('#btabs').children) b.classList.toggle('on', b.dataset.t === this.tab); $('#b-b-rub').classList.toggle('on', this.rub); if (!this.t) return; const L = this.items();
    $('#bitems').innerHTML = this.tab === 'road' ? STYLES.map((s, i) => `<button class="rd${this.P.c === i ? ' on' : ''}" data-c="${i}" aria-label="${s.n}"><em style="background:${s.rb ? `linear-gradient(90deg,${s.rb.map((c, j) => `${c} ${j / 7 * 100}% ${(j + 1) / 7 * 100}%`).join(',')})` : `linear-gradient(90deg,${s.r} 8%,${s.l} 8% 14%,${s.r} 14% 86%,${s.l} 86% 92%,${s.r} 92%)`};--d:${s.d}"></em></button>`).join('') : L.map(([k, n]) => `<button class="it${!this.rub && this.pick[this.tab] === k ? ' on' : ''}" data-k="${k}" aria-label="${n}"><em style="${cell(ORDER.indexOf(k))}"></em>${n}</button>`).join('');
    $('#bslots').innerHTML = [0, 1, 2].map(i => `<button data-n="${i}" class="${this.t.n === i ? 'on' : ''}" aria-label="Track ${i + 1}">${i + 1}</button>`).join(''); $('#b-b-undo').classList.toggle('no', !this.past?.length); this.ready();
  }
  ready() { const ok = !!this.t.R, go = $('#b-b-go'); go.classList.toggle('no', !ok); go.classList.toggle('pulse', ok && this.t.closed && this.past.length > 0 && !this.pen); }
  /* ---------- changing the track ---------- */
  fresh() { this.was = this.P.code(); this.loop = this.t.closed; }
  // runs a change, rebuilds the 3D track and remembers how to undo it
  change(fn, hold) { const a = this.P.code(), f = fn() || []; if (this.P.code() === a) return false; this.t.build(f); if (!hold) this.commit(); return true; }
  commit() { const c = this.P.code(); if (c === this.was) return; this.past.push(this.was); if (this.past.length > 60) this.past.shift(); this.was = c; this.t.keep(); $('#b-b-undo').classList.remove('no'); this.ready(); if (this.t.closed && !this.loop) { sfx.win(); this.hint('Your race track is ready! Tap Drive!'); const [x, z] = this.t.mid(this.P.s.i); for (let i = 0; i < 3; i++) setTimeout(() => this.t.w.fx.confetti(V.set(x, this.t.y + 40, z), 60, 60), i * 200); } this.loop = this.t.closed; }
  undo() { const c = this.past.pop(); if (!c) return sfx.no(); sfx.swipe(); this.t.plan = new Plan(c); this.t.build(); this.was = c; this.loop = this.t.closed; this.t.keep(); this.panel(); }
  dice() { sfx.find(); this.change(() => { const old = this.P; this.t.plan = surprise(Object.keys(PIECES).filter(k => k !== 'b'), Object.keys(TOYS), STYLES.length); if (old.code() === this.t.plan.code()) return []; return [...Array(TN).keys()]; }); this.t.boom(); this.panel(); say(['Wow, what a track!', 'Surprise!', 'Look at that!', 'This one is wild!'][Math.floor(Math.random() * 4)], true); }
  drive() { if (!this.t.R) { sfx.no(); return this.hint('Draw a road first!'); } sfx.win(); this.on.drive(); }
  begin(c) {
    this.last = c; this.n = 0; this.act = this.rub ? 'rub' : this.tab; if (this.act === 'rub') return this.wipe(c); if (this.act === 'road') { const r = this.P.r[c]; if (!r) this.lay(() => this.P.road(c), c); else sfx.tap(); return; }
    const id = this.pick[this.tab], toy = this.act === 'toy'; let why = '', fit = []; const did = this.change(() => { const r0 = this.P.r.slice(), p0 = this.P.p.slice(); why = toy ? this.P.toy(c, id) : this.P.put(c, id); for (let i = 0; i < TN; i++) if (this.P.r[i] !== r0[i] || this.P.p[i] !== p0[i] || i === c) fit.push(i); return why ? [] : fit; });
    if (why) { sfx.no(); this.hint(WHY[why]); } else { sfx.pop(); if (did) { sfx.star(3 + (this.past.length % 5)); this.puff(c, '#ffe27a'); } const s = PIECES[id]?.say; if (s) say(s, true); this.panel(); }
  }
  move(c) { if (c === this.last || !this.act) return; const a = this.last; this.last = c; if (this.act === 'rub') return this.wipe(c); if (this.act === 'road') this.lay(() => this.P.drag(a, c), c); }
  end() { if (!this.act) return; this.act = ''; if (this.t && !this.pen) this.commit(); }
  lay(fn, c) { const off = []; if (this.change(() => { const m = this.P.m.slice(), r = this.P.r.slice(); off.push(...(fn() || [])); return [...Array(TN).keys()].filter(i => r[i] !== this.P.r[i] && m[i] !== undefined && this.P.p[i]); }, true)) { sfx.star(this.n++); for (const i of off) this.puff(i, '#ffffff'); this.puff(c, '#ffffff', 5); } }
  wipe(c) { if (this.change(() => { this.P.erase(c); return []; }, true)) { sfx.pop(); this.puff(c, '#ffffff', 14); } }
  puff(i, col, n = 16) { const [x, z] = this.t.mid(i); this.t.w.fx.sparkle(V.set(x, this.t.y + 12, z), col, n, 60); }
  /* ---------- looking down at the mat ---------- */
  at(px, py) { V.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, .5).unproject(this.cam).sub(this.cam.position); const o = this.cam.position, k = (this.t.y - o.y) / V.y; return k > 0 ? this.t.cell(o.x + V.x * k, o.z + V.z * k) : -1; }
  place(d, el, yaw) { const c = this.cam; c.position.set(this.t.cx + Math.sin(yaw) * Math.cos(el) * d, this.t.y + Math.sin(el) * d, this.t.cz + Math.cos(yaw) * Math.cos(el) * d); c.lookAt(this.t.cx, this.t.y, this.t.cz); c.updateMatrixWorld(); }
  // finds the distance where the whole mat just fits into the space the panel leaves free
  fit() {
    const W = innerWidth, H = innerHeight, c = this.cam, p = $('#bbot').getBoundingClientRect(), side = p.height > H * .7 && p.width < W * .6, top = $('#btop').getBoundingClientRect().bottom, F = side ? { l: 0, r: p.left, t: H < 460 ? 4 : top, b: H } : { l: 0, r: W, t: top * .8, b: p.top || H }, fw = F.r - F.l - 12, fh = F.b - F.t - 12; this.yaw = fw / fh < .95 ? Math.PI / 2 : 0; this.el = 1.1; c.aspect = W / H; c.clearViewOffset(); c.updateProjectionMatrix();
    const X = TW * TILE / 2 + 22, Z = TH * TILE / 2 + 22, box = d => { this.place(d, this.el, this.yaw); let a = 1e9, b = -1e9, e = 1e9, g = -1e9; for (const x of [-X, X]) for (const z of [-Z, Z]) { V.set(this.t.cx + x, this.t.y, this.t.cz + z).project(c); const q = (V.x * .5 + .5) * W, r = (.5 - V.y * .5) * H; a = Math.min(a, q); b = Math.max(b, q); e = Math.min(e, r); g = Math.max(g, r); } return [a, b, e, g]; };
    let lo = 200, hi = 9000; for (let i = 0; i < 24; i++) { const d = (lo + hi) / 2, [a, b, e, g] = box(d); if (b - a > fw || g - e > fh) lo = d; else hi = d; } this.dist = hi; c.near = hi * .2; const [a, b, e, g] = box(hi); c.setViewOffset(W, H, (a + b) / 2 - (F.l + F.r) / 2, (e + g) / 2 - (F.t + F.b) / 2, W, H); this.size = [W, H];
  }
  update(dt) {
    if (this.size?.[0] !== innerWidth || this.size?.[1] !== innerHeight) this.fit(); this.sweep = damp(this.sweep, 0, 3.4, dt); if (this.sweep < .002) this.sweep = 0; const s = this.sweep; this.place(this.dist * (1 + s * .5), this.el - s * .55, this.yaw + s * .5); const i = this.kb ? this.cur : this.hov, m = this.mark; m.visible = i >= 0 && !(this.act && !this.kb); if (m.visible) { const [x, z] = this.t.mid(i); m.position.set(x, this.t.y + .5, z); m.material.color.set(this.rub ? '#ff8f8f' : this.pen ? '#8fffc0' : '#fff27a'); m.material.opacity = .42 + Math.sin(this.t.t * 6) * .1; } this.t.blocks(dt, []);
  }
  // arrow keys and controllers move a yellow square around
  key(d) {
    const L = this.items(), t = TABS.findIndex(q => q[0] === this.tab), D = { up: 0, right: 1, down: 2, left: 3 }[d]; if (d === 'back') return this.pen ? this.ok() : $('#b-b-back').click(); if (d === 'go') return this.drive(); if (d === 'undo') return this.undo(); if (d === 'rub') { this.pen = false; this.commit(); return $('#b-b-rub').click(); } if (d === 'tab') { sfx.tap(); return this.show(TABS[(t + 1) % 3][0]); }
    if (d === 'prev' || d === 'next') { const k = d === 'next' ? 1 : -1; if (this.tab === 'road') { const c = (this.P.c + k + STYLES.length) % STYLES.length; $(`#bitems [data-c="${c}"]`).click(); } else { const i = L.findIndex(q => q[0] === this.pick[this.tab]); $(`#bitems [data-k="${L[(i + k + L.length) % L.length][0]}"]`).click(); $('#bitems .on')?.scrollIntoView({ block: 'nearest', inline: 'center' }); } return; }
    const first = !this.kb; this.kb = true; if (d === 'ok') return this.ok(); if (D === undefined || first) return; const n = this.P.nb(this.cur, this.yaw ? (D + 3) % 4 : D); if (n < 0) return; const o = this.cur; this.cur = n; if (this.pen) { this.last = o; this.act = 'road'; this.move(n); } else sfx.tap();
  }
  ok() { if (this.tab === 'road' && !this.rub) { if (this.pen) { this.pen = false; this.end(); sfx.tap(); } else { this.pen = true; this.begin(this.cur); } this.ready(); return; } this.begin(this.cur); this.end(); }
}
