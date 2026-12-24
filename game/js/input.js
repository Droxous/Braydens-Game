// Touch joystick, mouse drag, keyboard and game controller, all feeding the same five numbers.
import { clamp } from './util.js';
import { save } from './save.js';
export const input = { x: 0, y: 0, boost: false, slow: false, go: false, kind: navigator.maxTouchPoints > 0 || matchMedia('(any-pointer:coarse)').matches ? 'touch' : 'keys', stick: null };
const keys = new Set(), press = new Map(); let hold = { boost: false, slow: false }, sx = 0, sy = 0, act = () => { }, pad = null, last = {};
export const onAction = f => { act = f; };
export const setHold = (k, v) => { hold[k] = v; };
const MAP = { KeyF: 'action', Enter: 'action', KeyE: 'action', KeyR: 'trick', KeyT: 'trick', KeyC: 'camera', KeyX: 'smoke', KeyL: 'land', KeyM: 'map', KeyP: 'pause', Escape: 'pause', KeyN: 'sky', KeyH: 'home', KeyG: 'pause', KeyV: 'swap', Tab: 'swap', KeyB: 'buddies', KeyJ: 'job', KeyK: 'weather' };
let playing = () => false; export const setPlaying = f => { playing = f; };
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (playing()) { if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Tab'].includes(e.code)) e.preventDefault(); input.kind = 'keys'; } keys.add(e.code); if (!e.repeat && MAP[e.code]) act(MAP[e.code]); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); hold = { boost: false, slow: false }; sx = sy = 0; });
export function bindStick(zone, base, knob) {
  let id = null, ox = 0, oy = 0; const R = () => base.offsetWidth * .36 || 60;
  const rest = () => { id = null; sx = sy = 0; base.classList.remove('on'); base.style.transform = ''; knob.style.transform = ''; };
  zone.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; try { zone.setPointerCapture(id); } catch { } const b = base.getBoundingClientRect(); ox = e.clientX; oy = e.clientY; const cx = b.left + b.width / 2, cy = b.top + b.height / 2; if (Math.hypot(ox - cx, oy - cy) < b.width * .62) { ox = cx; oy = cy; } else base.style.transform = `translate(${ox - cx}px,${oy - cy}px)`; base.classList.add('on'); input.kind = e.pointerType === 'mouse' ? 'mouse' : 'touch'; move(e); e.preventDefault(); });
  const move = e => { if (e.pointerId !== id) return; const r = R(); let dx = (e.clientX - ox) / r, dy = (e.clientY - oy) / r; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } knob.style.transform = `translate(${dx * r}px,${dy * r}px)`; const dz = v => Math.abs(v) < .1 ? 0 : (v - Math.sign(v) * .1) / .9; sx = dz(dx); sy = -dz(dy); };
  zone.addEventListener('pointermove', move); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(k, e => { if (e.pointerId === id) rest(); });
}
export function pollPad(nav) { // returns true while a controller is steering
  const g = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected && p.buttons.length > 9); pad = g || null; if (!g) return false; const b = i => !!g.buttons[i]?.pressed, edge = (i, n) => { const v = b(i); if (v && !last[i]) n(); last[i] = v; };
  if (playing()) { edge(1, () => act('action')); edge(2, () => act('trick')); edge(3, () => act('camera')); edge(4, () => act('swap')); edge(5, () => act('land')); edge(8, () => act('map')); edge(9, () => act('pause')); edge(0, () => { }); } else { edge(0, () => nav('ok')); edge(1, () => nav('back')); edge(12, () => nav('up')); edge(13, () => nav('down')); edge(14, () => nav('left')); edge(15, () => nav('right')); edge(9, () => nav('back')); edge(2, () => nav('rub')); edge(3, () => nav('tab')); edge(4, () => nav('prev')); edge(5, () => nav('next')); edge(8, () => nav('undo')); edge(7, () => nav('go')); const ax = Math.abs(g.axes[0]) > .6 ? Math.sign(g.axes[0]) : 0, ay = Math.abs(g.axes[1]) > .6 ? Math.sign(g.axes[1]) : 0; if (ax !== last.ax && ax) nav(ax > 0 ? 'right' : 'left'); if (ay !== last.ay && ay) nav(ay > 0 ? 'down' : 'up'); last.ax = ax; last.ay = ay; }
  return true;
}
let kx = 0, ky = 0;
export function readInput(dt) {
  const k = c => keys.has(c), tx = (k('ArrowRight') || k('KeyD') ? 1 : 0) - (k('ArrowLeft') || k('KeyA') ? 1 : 0), ty = (k('ArrowUp') || k('KeyW') ? 1 : 0) - (k('ArrowDown') || k('KeyS') ? 1 : 0), r = 1 - Math.exp(-7 * dt); kx += (tx - kx) * r; ky += (ty - ky) * r;
  let x = sx + kx, y = sy + ky, boost = hold.boost || k('Space'), slow = hold.slow || k('ShiftLeft') || k('ShiftRight') || k('KeyQ'); if (pad) { const dz = v => Math.abs(v) < .16 ? 0 : v; const px = dz(pad.axes[0]), py = -dz(pad.axes[1]); if (px || py) input.kind = 'pad'; x += px; y += py; const b = i => pad.buttons[i]?.value > .3; boost ||= b(0) || b(7); slow ||= b(6); }
  if (save.invert) y = -y; input.x = clamp(x, -1, 1); input.y = clamp(y, -1, 1); input.boost = boost; input.slow = slow; return input;
}
