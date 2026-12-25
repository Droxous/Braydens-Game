// The adventures: which parts there are, where they happen, and the screen to pick one.
import { save, store } from './save.js';
import { sfx, say } from './audio.js';
import { icon } from './icons.js';
import { zoneById } from './world/zones.js';
import { Quest } from './quest.js';
import { SPACE } from './space.js';
import { SEA } from './sea.js';
import { TRAIN } from './rail.js';
import { SHOW } from './show.js';
import { TOWER } from './tower.js';
import { STORY } from './story.js';
import { RAINBOW } from './story2.js';
import { WORLD } from './passport.js';
import { SCHOOL } from './school.js';
import { SOCCER } from './soccer.js';
import { CRASH } from './crash.js';
import { BUILD } from './build.js';
import { FARM } from './farm.js';
import { WILD } from './wild.js';
const $ = s => document.querySelector(s);
// three shelves, so that everything is easy to find
export const GROUPS = [['tale', 'Stories', 'book'], ['work', 'Jobs', 'cap'], ['fun', 'Games', 'trophy']];
export const ADV = [
  { id: 'story', name: 'Star story', say: 'Catch silly Professor Pickle and bring the ten golden stars home!', col: '#6a2fb0', g: 'tale', parts: STORY },
  { id: 'rainbow', name: 'Rainbow story', say: 'Grumpy Baron Broccoli took all the colors! Win back the seven rainbow candies!', col: '#ff4d8d', g: 'tale', parts: RAINBOW },
  { id: 'world', name: 'World passport', say: 'Fly to nine countries, make friends and collect all the stamps!', col: '#1f9ad6', g: 'tale', parts: WORLD },
  { id: 'space', name: 'Space trip', say: 'Blast off to Mars and Saturn!', col: '#5b34c4', g: 'tale', parts: SPACE },
  { id: 'sea', name: 'Under the sea', say: 'Whales, sharks and sunken treasure!', col: '#0f8fc4', g: 'tale', parts: SEA },
  { id: 'school', name: 'Pilot school', say: 'Learn to fly, and get a real pilot license!', col: '#2f8bff', g: 'work', parts: SCHOOL },
  { id: 'train', name: 'Train driver', say: 'Drive four real trains! Choo choo!', col: '#c9402a', g: 'work', parts: TRAIN },
  { id: 'build', name: 'Bridge builder', say: 'Dig, push, lift and roll. Build a giant bridge!', col: '#ff8a1f', g: 'work', parts: BUILD },
  { id: 'farm', name: 'Farm life', say: 'Plant, harvest, feed the animals and grow a giant pumpkin!', col: '#4fa83a', g: 'work', parts: FARM },
  { id: 'wild', name: 'Animal life', say: 'Be an eagle, a bee, a dolphin, a dragon and a T. rex!', col: '#d9822b', g: 'fun', parts: WILD },
  { id: 'soccer', name: 'Car soccer', say: 'Kick the giant ball with your car and win the golden cup!', col: '#1fa85a', g: 'fun', parts: SOCCER },
  { id: 'smash', name: 'Smash yard', say: 'Bowling, towers, jelly and a wrecking ball! Boom!', col: '#ff7a1f', g: 'fun', parts: CRASH },
  { id: 'show', name: 'Air show', say: 'Tricks, smoke and fireworks!', col: '#e0457b', g: 'fun', parts: SHOW },
  { id: 'tower', name: 'Control tower', say: 'Guide every plane to the right gate!', col: '#1f7ae6', g: 'work', parts: TOWER }
];
ADV.sort((a, b) => GROUPS.findIndex(g => g[0] === a.g) - GROUPS.findIndex(g => g[0] === b.g));
export const partKey = (a, p) => `${a.id}:${p.id}`;
export const partOf = key => { for (const a of ADV) { const i = a.parts.findIndex(p => partKey(a, p) === key); if (i >= 0) return [a, i]; } return null; };
export const advDone = a => a.parts.filter(p => save.adv[partKey(a, p)]).length;
const nextIn = a => { const i = a.parts.findIndex(p => !save.adv[partKey(a, p)]); return i < 0 ? 0 : i; };
// start one part. Afterwards the yellow button leads to the next one
export function playPart(c, a, i, opt = {}) {
  const P = a.parts[i]; save.last.adv = a.id; store(); if (P.open) return P.open(c, a, i);
  const go = () => c.start(P.zone, { ride: P.ride, play: ms => { const d = P.make(ms), was = d.after; d.after = (q, n) => { won(c, a, i, n); was?.(q, n); opt.after?.(q, n); }; return new Quest(ms, d); } }); return P.trip && c.trip ? c.trip(P.trip, P.ride, go) : go();
}
export function won(c, a, i, n) { const k = partKey(a, a.parts[i]), ms = c.missions; save.adv[k] = Math.max(save.adv[k] || 0, n); store(); const p = a.parts[i + 1]; if (p) ms.nextPart = { id: 'next' + partKey(a, p), t: `Next: ${p.name}`, ico: 'next', go: () => playPart(c, a, i + 1) }; else ms.nextPart = null; }

export class Adventures {
  constructor(on) { this.on = on; $('#alist').addEventListener('click', e => { const b = e.target.closest('.ac'); if (!b || $('#alist').dataset.drag) return; sfx.tap(); this.pick(b.dataset.v); }); $('#apath').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sfx.tap(); this.part(+b.dataset.i); }); }
  group(g) { const L = ADV.filter(a => a.g === g); this.pick((L.find(a => a.id === this.seen?.[g]) || L[0]).id); }
  show() { $('#a-g').innerHTML = GROUPS.map(([id, n, ico]) => `<button data-g="${id}"><i>${icon(ico)}</i><span>${n}</span></button>`).join(''); $('#alist').innerHTML = ADV.map(a => { const n = advDone(a), all = a.parts.length; return `<button class="ac" data-v="${a.id}"><em style="background-image:url(img/adv-${a.id}.webp);background-color:${a.col}"></em>${n ? `<span class="ct${n === all ? ' full' : ''}">${n} / ${all}</span>` : ''}${a.name}</button>`; }).join(''); this.pick(ADV.some(a => a.id === save.last.adv) ? save.last.adv : ADV[0].id, true); }
  pick(id, quiet) {
    const a = this.a = ADV.find(a => a.id === id); (this.seen ||= {})[a.g] = id; $('#a-g').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.g === a.g)); { const b = $('#b-a-lic'), w = id === 'world'; b.hidden = !(w || id === 'school' && save.lic); b.querySelector('span').textContent = w ? 'My passport' : 'My license'; b.querySelector('i').innerHTML = icon(w ? 'globe' : 'card'); } document.querySelectorAll('.ac').forEach(b => { const q = b.dataset.v === id; b.hidden = ADV.find(x => x.id === b.dataset.v).g !== a.g; b.classList.toggle('on', q); if (q) { const l = $('#alist'); l.scrollLeft = b.offsetLeft - l.offsetLeft - l.clientWidth / 2 + b.offsetWidth / 2; } });
    $('#apath').innerHTML = a.parts.map((p, i) => { const s = save.adv[partKey(a, p)] || 0; return `<button data-i="${i}" class="${s ? 'dn' : ''}" aria-label="${p.name}"><b>${i + 1}</b><span class="ts">${[1, 2, 3].map(k => `<i class="${k <= s ? 'y' : ''}">${icon('star')}</i>`).join('')}</span></button>`; }).join('<u></u>'); this.part(nextIn(a), true); if (!quiet) say(`${a.name}! ${a.say}`, true);
  }
  part(i, quiet) { this.i = i; const p = this.a.parts[i]; document.querySelectorAll('#apath button').forEach((b, k) => { b.classList.toggle('on', k === i); if (k === i) b.scrollIntoView({ block: 'nearest', inline: 'center' }); }); $('#a-name').textContent = this.a.parts.length > 1 ? p.name : this.a.name; $('#a-say').textContent = this.a.parts.length > 1 ? p.place || zoneById(p.zone)?.name || '' : this.a.say; this.on.zone(p.zone ? zoneById(p.zone) : null); if (!quiet) say(p.name, true); }
  step(d) { const L = ADV, i = L.indexOf(this.a); this.pick(L[(i + d + L.length) % L.length].id); }
  stepPart(d) { const n = this.a.parts.length; this.part((this.i + d + n) % n); }
  go() { this.on.play(this.a, this.i); }
}
