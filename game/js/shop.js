// The paint shop panel in the hangar: pick colours, a pattern, a sticker and a number, and see them on the vehicle straight away.
import { COLORS, PATTERNS, STICKS, look, against, patternInto, stickerInto } from './paint.js';
import { icon } from './icons.js';
import { save, store } from './save.js';
import { sfx, say } from './audio.js';
const TABS = [['color', 'Colors', 'brush'], ['pattern', 'Patterns', 'pattern'], ['sticker', 'Stickers', 'star'], ['number', 'Number', 'number']], $ = s => document.querySelector(s);
const TALK = { color: 'Pick your colors!', pattern: 'Pick a pattern!', sticker: 'Pick a sticker!', number: 'Pick your number!' }, any = L => L[Math.floor(Math.random() * L.length)];
export class Shop {
  constructor(on) {
    this.on = on; this.tab = 'color'; $('#stabs').innerHTML = TABS.map(t => `<button data-t="${t[0]}"><i>${icon(t[2])}</i><span>${t[1]}</span></button>`).join('');
    $('#stabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sfx.tap(); this.tab = b.dataset.t; say(TALK[this.tab], true); this.draw(); });
    $('#srows').addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.pick(b.dataset.k, b.dataset.v, b.getAttribute('aria-label')); });
    $('#b-dice').addEventListener('click', () => { const a = any(COLORS)[0], b = any(COLORS.filter(q => q[0] !== a))[0], c = any(COLORS.filter(q => q[0] !== a && q[0] !== b))[0]; sfx.find(); this.set({ a, b, c, p: Math.random() < .85 ? any(PATTERNS.slice(1))[0] : '', s: Math.random() < .65 ? any(STICKS.slice(1))[0] : '', n: Math.random() < .6 ? String(1 + Math.floor(Math.random() * 99)) : '' }); say(any(['Wow!', 'Super cool!', 'Look at that!', 'Awesome!', 'So shiny!']), true); });
    $('#b-wash').addEventListener('click', () => { sfx.splash(); this.set({ a: null, b: null, c: null, p: '', s: '', n: '' }); say('All clean!', true); });
  }
  open(def) { this.def = def; this.L = look(save.paint[def.id]) || {}; this.tab = 'color'; this.draw(); }
  pick(k, v, name) {
    if (k === 'n') { const o = this.L.n || ''; v = v === '' ? '' : o.length === 1 && o !== '0' ? o + v : v; name = v || name; }
    sfx[v ? 'pop' : 'tap'](); this.set({ [k]: v || null }); say(name, true);
  }
  set(p) { Object.assign(this.L, p); const L = look(this.L); save.paint[this.def.id] = L || 0; store(); this.draw(); clearTimeout(this.to); this.to = setTimeout(() => this.on.changed(), 20); }
  draw() {
    const L = this.L, P = this.def.o.pal, base = L.a || P.base, col = L.c || against(base), T = this.tab; for (const b of $('#stabs').children) b.classList.toggle('on', b.dataset.t === T);
    const btn = (k, v, n, cls, inner = '', st = '') => `<button class="${cls}${(L[k] || '') === v || (k === 'c' && v === col) ? ' on' : ''}" data-k="${k}" data-v="${v}" aria-label="${n}"${st ? ` style="${st}"` : ''}>${inner}</button>`;
    const sws = (k, own) => (own ? btn(k, '', 'Factory paint', 'sw own', '', `background:conic-gradient(${own} 0 25%,#fff 0 50%,${own} 0 75%,#fff 0)`) : '') + COLORS.map(c => btn(k, c[0], c[1], 'sw' + (c[1] === 'Gold' || c[1] === 'Silver' ? ' shine' : ''), '', `background-color:${c[0]}`)).join('');
    const row = (t, h) => `<div class="srow">${t ? `<b>${t}</b>` : ''}<div>${h}</div></div>`;
    $('#srows').innerHTML = T === 'color' ? row('Body', sws('a', P.base)) + row('Trim', sws('b', P.accent))
      : T === 'pattern' ? row('', PATTERNS.map(p => btn('p', p[0], p[1], 'pt', `<canvas width="132" height="76"></canvas><span>${p[1]}</span>`)).join('')) + (L.p && L.p !== 'rainbow' ? row('Color', sws('c')) : '')
        : T === 'sticker' ? row('', STICKS.map(p => btn('s', p[0], p[1], 'st', p[0] ? '<canvas width="112" height="112"></canvas>' : icon('x'))).join(''))
          : row('', btn('n', '', 'No number', 'nb', icon('x')) + [...'1234567890'].map(n => `<button class="nb${(L.n || '').includes(n) ? ' on' : ''}" data-k="n" data-v="${n}" aria-label="${n}">${n}</button>`).join(''));
    for (const c of document.querySelectorAll('#srows canvas')) { const v = c.parentNode.dataset.v, g = c.getContext('2d'); if (T === 'pattern') { g.fillStyle = base; g.fillRect(0, 0, c.width, c.height); if (v) patternInto(g, v, col, c.width, c.height); } else stickerInto(g, v, 56, 56, 48); }
  }
}
