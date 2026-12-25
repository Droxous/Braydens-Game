// Play time, set by a grown-up: so many minutes a day, soft warnings, a gentle landing and a good-night screen.
import { save, captain } from './save.js';
import { sfx, say } from './audio.js';
import { icon } from './icons.js';
const $ = s => document.querySelector(s), KEY = 'sky-adventure-time', day = () => { const d = new Date(Date.now() - 4 * 36e5); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }; // a day starts at four in the morning
const pals = () => Object.keys(save.found).length;

export class Clock {
  constructor(on) { this.on = on; this.s = null; try { this.s = JSON.parse(localStorage.getItem(KEY)); } catch { } this.roll(); this.w = 0; this.told = 0; this.bind(); }
  // a new day: start from zero
  roll() { const d = day(); if (this.s?.d !== d) this.s = { d, u: 0, add: 0, free: 0, s0: save.stars, k0: pals() }; }
  keep() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { } }
  get on1() { return save.limit > 0 && !this.s.free; } get left() { return save.limit * 60 + this.s.add - this.s.u; } get over() { return this.on1 && this.left <= 0; }
  tick(ms, idle) {
    if (!this.on1 || document.hidden) return; this.roll(); if (this.over && this.asleep) return; const was = this.left; if (!idle) this.s.u += Math.min(ms, 1000) / 1000; if ((this.w += ms) > 5000) { this.w = 0; this.keep(); } const l = this.left;
    for (const [t, a, b] of [[300, 'Five more minutes!', 'Then it is time for a break'], [60, 'One more minute!', 'Let’s finish up']]) if (was > t && l <= t && save.limit * 60 + this.s.add > t + 30) { this.on.tell(a, b); say(`${a} ${b}.`, true); sfx.ding(); } if (l <= 0) this.on.up(-l);
  }
  more(min) { if (min) this.s.add += min * 60 + Math.max(0, -this.left); else this.s.free = 1; this.told = 0; this.asleep = false; this.keep(); }
  /* ---------- good night ---------- */
  show() {
    this.asleep = true; this.keep(); const h = new Date().getHours(), night = h >= 18 || h < 6, n = Math.max(0, save.stars - this.s.s0), k = Math.max(0, pals() - this.s.k0), e = $('#bye'); e.dataset.n = night ? 1 : 0; $('#bye-t').textContent = night ? `Good night, ${captain()}!` : `Time for a break, ${captain()}!`; $('#bye-s').textContent = night ? 'Your plane is asleep. See you tomorrow!' : 'Your plane is having a nap. See you tomorrow!';
    $('#bye-n').innerHTML = [[n, 'star', n === 1 ? 'star' : 'stars'], [k, 'book', k === 1 ? 'new sticker' : 'new stickers']].filter(a => a[0]).map(a => `<span><i>${icon(a[1])}</i>${a[0]} ${a[2]}</span>`).join(''); if (!$('#bye-p').firstChild) $('#bye-p').innerHTML = sleeper(); say(night ? `Good night, ${captain()}! Sweet dreams!` : `Time for a break, ${captain()}! That was great flying!`, true);
  }
  /* ---------- only for grown-ups ---------- */
  ask(done) { this.done = done; const a = 6 + Math.floor(Math.random() * 4), b = 6 + Math.floor(Math.random() * 4); this.sum = String(a * b); this.typed = ''; $('#gt-q').textContent = `${a} × ${b} =`; $('#gate').classList.remove('ok', 'no'); this.on.open('gate'); this.draw(); }
  draw() { $('#gt-a').textContent = this.typed || '?'; }
  key(k) { const g = $('#gate'); if (g.classList.contains('ok')) return; if (k === 'x') this.typed = this.typed.slice(0, -1); else if (this.typed.length < 3) this.typed += k; sfx.tap(); g.classList.remove('no'); this.draw(); if (this.typed.length < this.sum.length || k === 'x') return; if (this.typed === this.sum) { sfx.find(); this.done(); } else { sfx.no(); g.classList.add('no'); this.typed = ''; setTimeout(() => this.draw(), 500); } }
  bind() {
    $('#gt-k').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 'x', 0].map(k => `<button class="btn white" data-k="${k}">${k === 'x' ? `<i>${icon('undo')}</i>` : k}</button>`).join(''); $('#gt-k').addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.key(b.dataset.k); }); addEventListener('keydown', e => { if (this.on.modal() === 'gate' && !$('#gate').classList.contains('ok') && /^[0-9]$|^Backspace$/.test(e.key)) { e.stopImmediatePropagation(); this.key(e.key === 'Backspace' ? 'x' : e.key); } }, true);
    $('#bye-g').addEventListener('click', () => { sfx.tap(); this.ask(() => { $('#gate').classList.add('ok'); }); }); $('#gt-m').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sfx.tap(); this.more(+b.dataset.m); this.on.awake(); });
  }
}
// a sleeping plane under the moon
const sleeper = () => `<svg viewBox="0 0 640 380" role="img" aria-label="A sleeping plane"><g class="zz" font-family="Fredoka" font-weight="700" fill="#fff"><text x="452" y="120" font-size="44">Z</text><text x="492" y="82" font-size="58">Z</text><text x="544" y="40" font-size="74">Z</text></g>
<ellipse cx="320" cy="470" rx="1500" ry="190" class="hill"/><ellipse cx="320" cy="296" rx="210" ry="16" fill="#000" opacity=".18"/><g class="snooze"><path d="M118 168l-58-86h52l74 66z" fill="#e0392f"/><path d="M92 206l-52 6 6 18 82 4z" fill="#ff5648"/><rect x="86" y="140" width="428" height="122" rx="61" fill="#fff"/><path d="M96 218q220 40 410 0a61 61 0 0 1-55 44H147a61 61 0 0 1-51-44z" fill="#2a9df4"/><path d="M250 214h136l-104 88h-62z" fill="#ff5648"/><path d="M250 214h136l-22 19H244z" fill="#ff8177"/>
<g fill="none" stroke="#0b2a6b" stroke-width="8" stroke-linecap="round"><path d="M414 178q17 18 34 0M466 178q15 18 30 0"/><path d="M446 216q12 12 24 0"/></g><circle cx="410" cy="206" r="11" fill="#ffb3ac"/><circle cx="494" cy="206" r="9" fill="#ffb3ac"/><g fill="#9fd4fb"><circle cx="190" cy="184" r="14"/><circle cx="238" cy="184" r="14"/><circle cx="286" cy="184" r="14"/><circle cx="334" cy="184" r="14"/></g>
<path d="M452 142q-2-54 62-60 34-2 58 22-34-4-44 12 0 20-8 38z" fill="#8a5cff"/><path d="M452 146q32-20 70 4l-4 14q-34-20-64-2z" fill="#fff"/><circle cx="574" cy="106" r="14" fill="#fff"/><path d="M108 262q100 34 214 8l-12 28q-104 26-200-4z" fill="#ffd12e"/><path d="M120 276q90 26 190 4" stroke="#fff" stroke-width="6" fill="none" stroke-dasharray="2 18" stroke-linecap="round"/><circle cx="410" cy="276" r="18" fill="#22252a"/><circle cx="410" cy="276" r="7" fill="#c9ced6"/></g></svg>`;
