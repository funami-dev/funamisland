// Gemeinsames für die Tests: Inseln zum Prüfen, jede wird je Datei nur einmal erzeugt.
import { generate } from '../src/world.js';
import { cleanLook } from '../src/look.js';
import { walkable } from '../src/walk.js';
import { MOST, nearest } from '../src/home.js';
import { rng } from '../src/noise.js';
import { COLORS, KINDS } from '../src/objects/furniture.js';

const COUNT = Number(process.env.INSELN) || 0;
/** Startwerte: die ersten hatten früher Fehler (abgeschnittene Fischerhütte, zu enger Hafen, keine Fähre). INSELN=40 npm test nimmt 40 weitere dazu. */
export const seeds = (count) => [...[23757, 7919, 364274, 546411, 4242].slice(0, count), ...Array.from({ length: COUNT || Math.max(0, count - 5) }, (_, i) => 1000 + i * 137)];

const made = new Map();
export function island(seed) {
  if (!made.has(seed)) { const w = generate(seed); made.set(seed, { ...w, map: walkable(w.objects, w.land, w.gate) }); }
  return made.get(seed);
}
export const of = (objects, ...kinds) => objects.filter((o) => kinds.includes(o.kind));
export const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const LOOK = cleanLook({ name: 'Test' });

/** Zufällig, aber gültig eingerichtet. */
export function furnished(seed) {
  const r = rng(seed), items = [];
  for (let i = 0; i < 40 && items.length < MOST; i++) {
    const it = { k: KINDS[Math.floor(r() * KINDS.length)], x: 0, y: 0, r: Math.floor(r() * 4), c: Math.floor(r() * COLORS.length) }, at = nearest(items, it, r() * 4 - 2, -r() * 3);
    if (at) items.push({ ...it, ...at });
  }
  return items;
}

