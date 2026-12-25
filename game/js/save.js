// Remembers stars, stickers and settings on this device. Everything still works if storage is blocked.
// On a claude.ai page it also keeps a private copy with the player's own account, so an iPad and a PC share progress.
const KEY = 'sky-adventure-1';
const base = { name: 'Captain', stars: 0, found: {}, zones: {}, plane: 'b747', last: { air: 'b747', car: 'super', boat: 'speed' }, seen: {}, paint: {}, done: {}, jobs: {}, tracks: { n: 0, s: [] }, voice: true, music: true, sound: true, invert: false, help: 0, quality: 'auto', flights: 0, unlocked: {}, reset: 0, adv: {}, days: {}, bday: '', party: 'auto', limit: 0, me: null, lic: null, bridge: '', mine: [], mcar: [], mboat: [], photos: {}, home: { t: 0, c: '', lv: 0, had: {}, big: {}, w: '', day: '', lap: 0, seen: 0 } };
const fresh = () => JSON.parse(JSON.stringify(base));
let d = {}; try { d = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { }
export const save = { ...fresh(), ...d }; save.last = { ...base.last, ...save.last }; save.home = { ...fresh().home, ...save.home }; for (const k of ['mine', 'mcar', 'mboat']) if (!Array.isArray(save[k])) save[k] = []; if (!Array.isArray(save.tracks?.s)) save.tracks = { n: 0, s: [] };

// how the co-pilot talks to the player: "Captain Sam", or just "Captain"
export const captain = () => save.name === base.name ? base.name : `${base.name} ${save.name}`;

let to; export function store() {
  clearTimeout(to); to = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } cloudSave(); }, 150);
}
export function resetSave() { const n = save.name; Object.keys(save).forEach(k => delete save[k]); Object.assign(save, fresh(), { name: n, reset: Date.now() }); store(); }

// Joins two saves without ever losing a star or sticker (unless "Start over" was pressed after the other one was saved).
export function mergeSave(o) {
  if (!o || typeof o !== 'object') return false; const num = v => Number.isFinite(v) ? v : 0, obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  if (num(o.reset) < save.reset) return false;
  if (num(o.reset) > save.reset) { const n = save.name; Object.assign(save, fresh(), { name: n, reset: o.reset }); }
  const was = JSON.stringify(save);
  save.stars = Math.max(save.stars, num(o.stars)); save.flights = Math.max(save.flights, num(o.flights)); save.help = Math.max(save.help, num(o.help));
  for (const k of ['found', 'zones', 'unlocked']) save[k] = { ...obj(o[k]), ...save[k] };
  for (const [k, v] of Object.entries(obj(o.done))) save.done[k] = typeof v === 'number' ? /best$/.test(k) && save.done[k] ? Math.min(save.done[k], v) : Math.max(num(save.done[k]), v) : save.done[k] ?? v;
  for (const [k, v] of Object.entries(obj(o.photos))) save.photos[k] = Math.max(num(save.photos[k]), num(v)); for (const [k, v] of Object.entries(obj(o.adv))) save.adv[k] = Math.max(num(save.adv[k]), num(v)); for (const [k, v] of Object.entries(obj(o.days))) if (/^\d{4}-\d\d-\d\d$/.test(k) && !save.days[k]) save.days[k] = v; if (!save.bday && /^\d\d-\d\d$/.test(o.bday)) save.bday = o.bday;
  save.paint = { ...obj(o.paint), ...save.paint }; for (const [k, v] of Object.entries(obj(o.jobs))) save.jobs[k] = Math.max(num(save.jobs[k]), num(v));
  const T = obj(o.tracks).s; if (Array.isArray(T)) for (let i = 0; i < 3; i++) if (typeof T[i]?.c === 'string' && num(T[i].t) > num(save.tracks.s[i]?.t)) save.tracks.s[i] = { c: T[i].c.slice(0, 400), t: num(T[i].t), b: num(T[i].b) }; // the newest drawing wins
  for (const k of ['mine', 'mcar', 'mboat']) if (Array.isArray(o[k])) for (let i = 0; i < 3; i++) if (num(o[k][i]?.t0) > num(save[k][i]?.t0)) { while (save[k].length <= i) save[k].push(null); save[k][i] = JSON.parse(JSON.stringify(o[k][i])); }
  const H = obj(o.home), h = save.home; h.had = { ...obj(H.had), ...h.had }; h.big = { ...obj(H.big), ...h.big }; h.lv = Math.max(num(h.lv), num(H.lv)); h.seen = Math.max(num(h.seen), num(H.seen)); if (num(H.lap) && (!h.lap || H.lap < h.lap)) h.lap = num(H.lap); if (typeof H.day === 'string' && H.day > h.day) h.day = H.day.slice(0, 10); if (typeof H.c === 'string' && num(H.t) > num(h.t)) { h.t = num(H.t); h.c = H.c.slice(0, 16000); h.w = typeof H.w === 'string' ? H.w.slice(0, 20) : ''; }
  if (!save.me && o.me) save.me = { ...obj(o.me) }; if (!save.lic && obj(o.lic).d) save.lic = { d: String(o.lic.d) };
  if (!save.bridge && /^[a-z]{1,9}$/.test(o.bridge)) save.bridge = o.bridge;
  if (typeof o.name === 'string' && o.name && save.name === base.name) save.name = o.name.slice(0, 14);
  return JSON.stringify(save) !== was;
}
let doc = null, ready = false, sending = false, again = false, last = '', ct;
function cloudSave() { if (!ready) return; clearTimeout(ct); ct = setTimeout(push, 2500); }
async function push() {
  if (sending) { again = true; return; } const s = JSON.stringify(save); if (s === last) return;
  sending = true; try { await doc.set(JSON.parse(s)); last = s; } catch { } sending = false; if (again) { again = false; cloudSave(); }
}
export async function cloudStart(changed) {
  try {
    if (!globalThis.claude?.use) return; const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return;
    doc = db.doc(`data/users/${id}/save`); let snap = await doc.get(); for (let i = 0; snap.metadata?.fromCache && i < 5; i++) { await new Promise(r => setTimeout(r, 1500)); snap = await doc.get(); } if (snap.metadata?.fromCache) return;
    if (snap.exists) { last = JSON.stringify(snap.data()); if (mergeSave(JSON.parse(last))) changed(); } ready = true; store();
  } catch { }
}
