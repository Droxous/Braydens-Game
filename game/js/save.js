// Remembers stars, stickers and settings on this device. Everything still works if storage is blocked.
const KEY = 'sky-adventure-1';
const base = { name: 'Brayden', stars: 0, found: {}, zones: {}, plane: 'b747', paint: {}, done: {}, voice: true, music: true, sound: true, invert: false, help: 0, quality: 'auto', flights: 0, unlocked: {} };
let d = {}; try { d = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { }
export const save = { ...base, ...d };
let to; export function store() { clearTimeout(to); to = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } }, 150); }
export function resetSave() { const n = save.name; Object.keys(save).forEach(k => delete save[k]); Object.assign(save, JSON.parse(JSON.stringify(base)), { name: n }); store(); }
