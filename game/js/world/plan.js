// The drawing of a home-made race track: which tiles have road, how they join up, and what stands on them.
// Only data and rules live here. track.js builds it in 3D, builder.js lets you draw it.
export const TW = 12, TH = 8, TN = TW * TH, TILE = 90, RW = 13; // tiles across and down, metres per tile, half the road width
export const DIR = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // north, east, south, west
const AX = [5, 10], opp = d => (d + 2) % 4, HEX = '0123456789abcdef', TURN = 'wxyz';
export const bits = m => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1) + (m >> 3 & 1);
const any = L => L[Math.floor(Math.random() * L.length)];

export class Plan {
  constructor(code) { this.clear(); if (code) this.read(code); }
  clear() { this.r = new Uint8Array(TN); this.m = new Uint8Array(TN); this.q = new Uint8Array(TN); this.p = Array(TN).fill(''); this.s = null; this.c = this.c || 0; this.up = new Map(); return this; }
  get empty() { return !this.r.some(Boolean) && !this.p.some(Boolean); }
  // small text for saving: two letters for every tile, then the start and the colour
  code() { let o = ''; for (let i = 0; i < TN; i++) o += (this.r[i] ? HEX[this.m[i]] : this.p[i] ? TURN[this.q[i]] : '.') + (this.p[i] === 'b' && this.q[i] ? 'B' : this.p[i] || '-'); return `${o}|${this.s ? `${this.s.i},${this.s.d},${this.s.u ? 1 : 0}` : ''}|${this.c}`; }
  read(t) {
    this.clear(); const [o, s, c] = String(t).split('|'); if (!o || o.length < TN * 2) return this;
    for (let i = 0; i < TN; i++) { const a = o[i * 2], b = o[i * 2 + 1], h = HEX.indexOf(a), w = TURN.indexOf(a); if (h >= 0) { this.r[i] = 1; this.m[i] = h; if (b === 'B') { this.p[i] = 'b'; this.q[i] = 1; } else if (/[a-z]/.test(b)) this.p[i] = b; } else if (w >= 0 && /[A-Z]/.test(b)) { this.p[i] = b; this.q[i] = w; } }
    for (let i = 0; i < TN; i++) for (let d = 0; d < 4; d++) if (this.m[i] >> d & 1) { const n = this.nb(i, d); if (n < 0 || !this.r[n]) this.m[i] &= ~(1 << d); else this.m[n] |= 1 << opp(d); }
    const [a, d, u] = (s || '').split(',').map(Number); if (a >= 0 && a < TN && d >= 0 && d < 4) this.s = { i: a, d, u: !!u }; this.c = Math.abs(+c || 0) % 8; this.fit(); return this;
  }
  nb(i, d) { const x = i % TW + DIR[d][0], y = Math.floor(i / TW) + DIR[d][1]; return x < 0 || y < 0 || x >= TW || y >= TH ? -1 : y * TW + x; }
  // 0 runs north to south, 1 runs west to east, 2 has no joins yet, -1 is a bend or a crossing
  axis(i) { if (!this.r[i]) return -1; const m = this.m[i]; return !m ? 2 : !(m & 10) ? 0 : !(m & 5) ? 1 : -1; }
  lay(i) { if (this.r[i]) return; this.r[i] = 1; this.m[i] = this.q[i] = 0; this.p[i] = ''; }
  join(i, d) { const n = this.nb(i, d); if (n < 0) return false; this.lay(i); this.lay(n); this.m[i] |= 1 << d; this.m[n] |= 1 << opp(d); return true; }
  joined(i, d) { return !!(this.m[i] >> d & 1); }
  // draw from one tile to another, one step at a time
  drag(a, b) { let n = 0; while (a !== b && n++ < 30) { const dx = b % TW - a % TW, dy = Math.floor(b / TW) - Math.floor(a / TW), d = Math.abs(dx) >= Math.abs(dy) ? dx > 0 ? 1 : 3 : dy > 0 ? 2 : 0; this.join(a, d); a = this.nb(a, d); } return this.fit(); }
  // a new tile hooks itself onto loose road ends next to it
  hook(i, straight) {
    this.lay(i); const E = []; for (let d = 0; d < 4; d++) { const n = this.nb(i, d); if (n >= 0 && this.r[n] && bits(this.m[n]) < 2) E.push([d, (this.m[n] >> d & 1 ? 0 : this.m[n] ? 2 : 1)]); } E.sort((a, b) => a[1] - b[1]);
    if (!E.length) return; const d = E[0][0]; this.join(i, d); const F = E.slice(1).filter(e => straight ? e[0] === opp(d) : true).sort((a, b) => (a[0] === opp(d) ? 0 : 1) - (b[0] === opp(d) ? 0 : 1))[0]; if (F) this.join(i, F[0]);
  }
  road(i) { if (!this.r[i]) this.hook(i); return this.fit(); }
  // takes one thing off a tile: first what stands on it, then the road
  erase(i) {
    if (this.p[i]) { this.p[i] = ''; this.q[i] = 0; } else if (this.r[i]) { this.r[i] = 0; for (let d = 0; d < 4; d++) { const n = this.nb(i, d); if (n >= 0) this.m[n] &= ~(1 << opp(d)); } this.m[i] = 0; } else return null; return this.fit();
  }
  /* ---------- special pieces ---------- */
  bridgeOK(i, a) { if ((this.m[i] & AX[a]) !== AX[a]) return false; for (const d of [a, a + 2]) { const n = this.nb(i, d); if (n < 0 || !this.r[n]) return false; if (this.p[n] === 'b') { if (this.q[n] !== a) return false; } else if (this.p[n] || this.m[n] & AX[1 - a]) return false; } return true; }
  bridge(i) {
    const m = this.r[i] ? this.m[i] : 0, has = a => (m & AX[a]) === AX[a], can = a => { if (m && !has(a) && m & AX[1 - a] && !has(1 - a)) return false; if (this.r[i] && this.axis(i) >= 0 && this.axis(i) < 2 && this.axis(i) !== a) return false; for (const d of [a, a + 2]) { const n = this.nb(i, d); if (n < 0) return false; if (this.r[n] && !(this.p[n] === 'b' ? this.q[n] === a : !(this.m[n] & AX[1 - a]))) return false; } return true; }, score = a => [a, a + 2].reduce((s, d) => { const n = this.nb(i, d); return s + (n >= 0 && this.r[n] ? 1 : 0) + (this.joined(i, d) ? 2 : 0); }, 0);
    const a = [1, 0].filter(can).sort((p, q) => score(q) - score(p))[0]; if (a === undefined) return false; this.lay(i); for (const d of [a, a + 2]) { this.join(i, d); const n = this.nb(i, d); if (this.p[n] !== 'b') this.p[n] = ''; } this.p[i] = 'b'; this.q[i] = a; return true;
  }
  // returns '' when it worked, or the reason why not
  put(i, id) {
    if (id === 'b') { if (!this.bridge(i)) return 'bridge'; this.fit(); return ''; }
    if (!this.r[i]) this.hook(i, true); const a = this.axis(i); if (a < 0) { this.fit(); return 'bend'; } if (this.up.has(i)) return 'ramp';
    if (id === 'start') { this.s = this.s?.i === i ? { i, d: opp(this.s.d), u: true } : { i, d: a === 0 ? 0 : 1, u: true }; this.p[i] = ''; } else { this.p[i] = id; this.q[i] = 0; } this.fit(); return '';
  }
  toy(i, id) { if (this.r[i]) return 'road'; if (this.p[i] === id) this.q[i] = (this.q[i] + 1) % 4; else { this.p[i] = id; this.q[i] = 0; } return ''; }
  // which way a piece on this tile faces: 0 north-south, 1 west-east
  lie(i) { return this.p[i] === 'b' ? this.q[i] : this.axis(i) === 0 ? 0 : 1; }
  // after every change: take off what no longer fits, find the bridge ramps and the start
  fit() {
    const off = []; for (let k = 0; k < 3; k++) for (let i = 0; i < TN; i++) if (this.r[i] && this.p[i] && !(this.p[i] === 'b' ? this.bridgeOK(i, this.q[i]) : this.axis(i) >= 0)) { off.push(i); this.p[i] = ''; this.q[i] = 0; }
    this.up = new Map(); for (let i = 0; i < TN; i++) if (this.r[i] && this.p[i] === 'b') { const a = this.q[i]; for (const d of [a, a + 2]) { const n = this.nb(i, d); if (this.p[n] === 'b') continue; const o = this.up.get(n) || { a, e: [0, 0] }; o.e[d === a ? (a ? 0 : 1) : (a ? 1 : 0)] = 1; this.up.set(n, o); } }
    this.begin(); return off;
  }
  /* ---------- the way round ---------- */
  exit(i, from, left) { const st = opp(from); if (this.joined(i, st)) return st; if (this.p[i] === 'b' && from % 2 !== this.q[i]) return -1; for (const o of left ? [(from + 1) % 4, (from + 3) % 4] : [(from + 3) % 4, (from + 1) % 4]) if (this.joined(i, o)) return o; return -1; }
  walk(i, d, left) {
    const S = [], seen = new Set(); let c = i, o = d, a = opp(d); if (!this.joined(i, d)) return { S: [{ i, a, o: -1 }], closed: false };
    for (let k = 0; k < 400; k++) { const key = c * 4 + o; if (seen.has(key)) return { S, closed: c === i && o === d }; seen.add(key); S.push({ i: c, a, o }); a = opp(o); c = this.nb(c, o); o = this.exit(c, a, left); if (o < 0) { S.push({ i: c, a, o: -1 }); return { S, closed: false }; } } return { S, closed: false };
  }
  best(i, d) { const A = this.walk(i, d, false), B = this.walk(i, d, true), v = w => (w.closed ? 1000 : 0) + w.S.length; return v(B) > v(A) ? B : A; }
  // keeps the start gate where it is as long as that makes sense, otherwise finds a good place for it
  begin() {
    const free = i => this.r[i] && !this.p[i] && !this.up.has(i) && this.axis(i) >= 0 && this.axis(i) < 2, good = s => s && free(s.i) && (this.m[s.i] & AX[s.d % 2 ? 1 : 0]) && this.joined(s.i, s.d), cur = good(this.s) ? this.best(this.s.i, this.s.d) : null; if (cur && (cur.closed || this.s.u)) return;
    let b = null, bv = cur ? cur.S.length / .6 : 1; for (let i = 0; i < TN; i++) if (free(i)) for (const d of this.axis(i) ? [1, 3] : [0, 2]) if (this.joined(i, d)) { const w = this.best(i, d), v = (w.closed ? 1000 : 0) + w.S.length; if (v > bv) { bv = v; b = { i, d, u: false }; } }
    if (b) this.s = b; else if (!cur) this.s = null;
  }
  way() { return this.s ? this.best(this.s.i, this.s.d) : { S: [], closed: false }; }
  // the middle line of the road as [x, z] points, measured from the corner of the mat
  line() {
    const { S, closed } = this.way(), P = [], T = TILE, H = T / 2, C = i => [(i % TW + .5) * T, (Math.floor(i / TW) + .5) * T]; S.forEach((s, k) => {
      const [x, z] = C(s.i), A = DIR[s.a], O = s.o < 0 ? null : DIR[s.o], first = !k; if (first) { P.push([x, z]); if (O) P.push([x + O[0] * H * .55, z + O[1] * H * .55]); return; }
      if (!O || s.o === opp(s.a)) { const e = O ? 1 : .72; for (const t of [0, .34, .67]) P.push([x + A[0] * (H - t * T * e), z + A[1] * (H - t * T * e)]); return; }
      const cx = x + (A[0] + O[0]) * H, cz = z + (A[1] + O[1]) * H; for (let j = 0; j < 5; j++) { const t = j / 5 * Math.PI / 2; P.push([cx - O[0] * H * Math.cos(t) - A[0] * H * Math.sin(t), cz - O[1] * H * Math.cos(t) - A[1] * H * Math.sin(t)]); }
    }); if (closed) { const [x, z] = C(S[0].i), A = DIR[opp(S[0].o)]; P.push([x + A[0] * H, z + A[1] * H], [x + A[0] * H * .5, z + A[1] * H * .5]); } return { P, closed, S };
  }
}

/* ---------- ready-made tracks ---------- */
const trace = (P, L) => { for (let i = 1; i < L.length; i++) P.drag(L[i - 1][1] * TW + L[i - 1][0], L[i][1] * TW + L[i][0]); return P; };
export function demo() {
  const P = trace(new Plan(), [[4, 6], [1, 6], [1, 3], [10, 3], [10, 1], [6, 1], [6, 6], [4, 6]]), at = (x, y) => y * TW + x; P.put(at(4, 6), 'start'); if (P.s.d !== 3) P.put(at(4, 6), 'start');
  for (const [x, y, k] of [[6, 3, 'b'], [2, 3, 'o'], [3, 3, 'j'], [8, 3, 'l'], [9, 1, 't'], [7, 1, 'c'], [6, 4, 's'], [2, 6, 'w'], [1, 4, 'd'], [10, 2, 'f']]) P.put(at(x, y), k);
  for (const [x, y, k] of [[3, 5, 'P'], [4, 4, 'E'], [8, 5, 'C'], [10, 5, 'G'], [9, 6, 'A'], [7, 6, 'F'], [3, 1, 'H'], [1, 1, 'A'], [4, 1, 'M'], [8, 2, 'B'], [11, 4, 'J'], [4, 7, 'P'], [11, 7, 'K'], [0, 7, 'J'], [2, 4, 'I']]) P.toy(at(x, y), k); P.c = 1; return P;
}
export function surprise(pieces, toys, styles) {
  let L, bestV = -1; for (let n = 0; n < 14; n++) { // grow a loop by pushing out bits of its side
    const w = 3 + Math.floor(Math.random() * 4), h = 2 + Math.floor(Math.random() * 3), x0 = 1 + Math.floor(Math.random() * (TW - w - 2)), y0 = 1 + Math.floor(Math.random() * (TH - h - 2)), A = []; for (let x = 0; x < w; x++) A.push([x0 + x, y0]); for (let y = 0; y < h; y++) A.push([x0 + w, y0 + y]); for (let x = 0; x < w; x++) A.push([x0 + w - x, y0 + h]); for (let y = 0; y < h; y++) A.push([x0, y0 + h - y]);
    const used = new Set(A.map(String)); for (let t = 0; t < 90 && A.length < 34; t++) { const k = Math.floor(Math.random() * A.length), R = A.slice(k).concat(A.slice(0, k)), len = 1 + Math.floor(Math.random() * 4), a = R[0], b = R[1], dx = b[0] - a[0], dy = b[1] - a[1]; let ok = true; for (let i = 0; i <= len && ok; i++) if (!R[i] || R[i][0] !== a[0] + dx * i || R[i][1] !== a[1] + dy * i) ok = false; if (!ok) continue; const s = Math.random() < .5 ? 1 : -1, N = []; for (let i = 0; i <= len; i++) N.push([a[0] + dx * i - dy * s, a[1] + dy * i + dx * s]); if (N.some(q => q[0] < 0 || q[1] < 0 || q[0] >= TW || q[1] >= TH || used.has(String(q)))) continue; for (let i = 1; i < len; i++) used.delete(String(R[i])); N.forEach(q => used.add(String(q))); A.splice(0, A.length, R[0], ...N, ...R.slice(len)); }
    let st = 0; for (let i = 0; i < A.length; i++) { const a = A[(i + A.length - 1) % A.length], b = A[(i + 1) % A.length]; if (a[0] === b[0] || a[1] === b[1]) st++; } const v = st * 2 - (A.length - st) * .8; if (v > bestV) { bestV = v; L = A; }
  }
  const P = trace(new Plan(), [...L, L[0]]), W = P.way().S; let bag = []; for (let k = 1; k < W.length - 1; k++) { const i = W[k].i, st = q => P.axis(W[q % W.length].i) >= 0; if (!st(k) || P.p[W[k - 1].i] || i === P.s.i || Math.random() < .2) continue; if (!bag.length) bag = [...pieces].sort(() => Math.random() - .5); const j = bag.findIndex(p => !/[jhl]/.test(p) || st(k + 1)); if (j >= 0) P.put(i, bag.splice(j, 1)[0]); }
  const free = [...Array(TN).keys()].filter(i => !P.r[i]).sort(() => Math.random() - .5).slice(0, 11 + Math.floor(Math.random() * 6)); for (const i of free) P.toy(i, any(toys)); P.c = Math.floor(Math.random() * styles); return P;
}
