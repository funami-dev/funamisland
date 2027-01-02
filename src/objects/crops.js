// Was auf den drei Feldern des Guts steht. Jede Zelle hat feste Plätze in eigenen Puffern, so kostet eine Änderung nur diese Zelle.
import { RAMP } from '../palette.js';
import { LAYOUT } from '../scene.js';
import { Stream } from '../stream.js';
import { hypot } from '../exact.js';
import { hash } from '../noise.js';
import { cellAt, CELLS, COLS, FED, fieldBox, FIELDS, ROWS, SOWN, STRAW, STUBBLE, TILLED, WET } from '../estate.js';

export const SLOTS = 32; // Halme je Zelle
export const WEEDS = 16; // show(): hier steht Unkraut, neben den Pflegebits aus estate.js
const KINDS = 4, HALVES = 2;
const leans = (px) => 128 + Math.round(Math.max(-15, Math.min(15, px)) * 8); // siehe BLADE in shaders.js

/** Halme einer Zelle: add(dx, dy, Höhe, Rampe, Helligkeit, Blüte, Neigung in Pixeln). step: 0 bis 3 (reif), crop: Nummer in CROPS, -1 Stoppeln. */
function grow(crop, step, rnd, add) {
  if (crop < 0) { for (let i = 0; i < 20; i++) add((i % 3) / 3 + 0.17 + (rnd() - 0.5) * 0.08, rnd(), 2 + (rnd() < 0.3), RAMP.straw, 0.16 + rnd() * 0.16); return; }
  if (step === 0) { for (let i = 0; i < 15; i++) add((i % 3) / 3 + 0.17, (Math.floor(i / 3) + 0.5) / 5 + (rnd() - 0.5) * 0.08, 2, RAMP.leaf, 0.5 + rnd() * 0.2); return; }
  const rows = (n, draw) => { for (let i = 0; i < n; i++) draw((i % 3) / 3 + 0.17 + (rnd() - 0.5) * 0.1, (Math.floor(i / 3) + rnd()) / Math.ceil(n / 3)); };
  if (crop === 0) rows(SLOTS, (x, y) => { // Weizen: grün, dann golden
    if (step === 1) add(x, y, 4 + rnd() * 2, RAMP.leaf, 0.46 + rnd() * 0.14);
    else if (step === 2) add(x, y, 8 + rnd() * 3, RAMP.meadow, 0.34 + rnd() * 0.14);
    else add(x, y, 10 + rnd() * 4, RAMP.straw, 0.3 + rnd() * 0.16);
  });
  else if (crop === 1) rows(SLOTS, (x, y) => { // Raps: reif in voller Blüte
    const bloom = rnd() < [0, 0, 0.12, 0.72][step];
    add(x, y, [0, 4, 8, bloom ? 9 : 7][step] + rnd() * 2, RAMP.leaf, 0.44 + rnd() * 0.16, bloom ? RAMP.yellow : 0);
  });
  else if (crop === 2) for (let i = 0; i < 4; i++) { // Mais: Stängel, überhängende Blätter, oben die Fahne
    const x = (i % 2) / 2 + 0.25 + (rnd() - 0.5) * 0.1, y = (i >> 1) / 2 + 0.25 + (rnd() - 0.5) * 0.14, h = [0, 9, 19, 27][step] + rnd() * 3, dry = step === 3;
    add(x, y, h, dry ? RAMP.meadow : RAMP.leaf, 0.36, dry ? RAMP.amber : 0);
    for (let k = 0; k < 7; k++) add(x, y, h * (0.35 + k * 0.1), rnd() < 0.3 && dry ? RAMP.straw : dry ? RAMP.meadow : RAMP.leaf, 0.34 + rnd() * 0.2, 0, (k % 2 ? 1 : -1) * (2 + rnd() * 3.5) * Math.min(1, h / 16));
  }
  else for (let i = 0; i < 32; i++) { // Kartoffeln: niedrige Büsche auf Dämmen
    const at = i % 5, x = [0.25, 0.75, 0.25, 0.75, 0.5][at] + (rnd() - 0.5) * 0.22, y = [0.15, 0.3, 0.6, 0.8, 0.05][at] + (rnd() - 0.5) * 0.22, h = [0, 3, 5, 6][step] + rnd() * 2;
    add(x, y, h, step === 3 && rnd() < 0.5 ? RAMP.meadow : RAMP.leaf, 0.36 + rnd() * 0.2, step === 2 && rnd() < 0.16 ? RAMP.white : 0, (rnd() - 0.5) * 7);
  }
}

/** Alle Felder des Guts mit Mitte at {x, y}. show(i, Zustand, Stufe) ändert eine Zelle, flush(g) lädt Geändertes nach. */
export function crops(at) {
  const soil = new Stream(LAYOUT.quad), plants = new Stream(LAYOUT.blade), shown = new Int16Array(CELLS).fill(-1), fresh = new Set();
  let skins;
  const put = (stream, i, ...values) => { const n = stream.count; stream.count = i; stream.push(...values); stream.count = Math.max(n, i + 1); };
  const groups = [];
  for (let f = 0; f < FIELDS; f++) for (let h = 0; h < HALVES; h++) {
    const b = fieldBox(f), n = COLS * ROWS / HALVES, first = (f * HALVES + h) * n;
    groups.push({ x: at.x + b.x, y: at.y + b.y - ROWS / 4 + h * ROWS / 2, r: hypot(COLS, ROWS / 2) / 2, h: 1.6, start: { quad: first, blade: first * SLOTS }, end: { quad: first + n, blade: (first + n) * SLOTS } });
  }
  return {
    kind: 'crops', x: at.x, y: at.y, r: 1, h: 0, beds: { quad: soil, blade: plants, groups },
    build(scene) {
      const skin = (paint) => Array.from({ length: KINDS }, (_, k) => scene.image((u, v, c) => { const X = Math.floor(u * 16), Y = Math.floor(v * 16); c.ramp = RAMP.soil; paint(X, Y, c, k * 7 + 1); c.amb += (hash(X, Y, k) - 0.5) * 0.1; }, [16, 16]));
      skins = {
        [STUBBLE]: skin((X, Y, c, k) => { c.amb = X % 5 === 2 ? 0.38 : 0.44; if (hash(X, Y, k) > 0.62) { c.ramp = RAMP.straw; c.amb = 0.28 + hash(Y, X, k) * 0.16; } }),
        [TILLED]: skin((X, Y, c, k) => { const t = (X + Math.round(hash(Y >> 2, k, 2))) % 4; c.amb = [0.38, 0.26, 0.1, 0.24][t]; if (hash(X >> 1, Y >> 1, k) > 0.9) c.amb += 0.14; }),
        [SOWN]: skin((X, Y, c) => { const t = X % 5; c.amb = t === 2 ? 0.2 : 0.32; }),
        wet: skin((X, Y, c) => { const t = X % 5; c.amb = t === 2 ? 0.06 : 0.17; }),
        fed: skin((X, Y, c, k) => { const t = (X + Math.round(hash(Y >> 2, k, 2))) % 4; c.amb = [0.38, 0.26, 0.1, 0.24][t]; if (hash(X >> 1, Y >> 1, k + 3) > 0.62) { c.ramp = RAMP.umber; c.amb = 0.1 + hash(X, Y, k) * 0.2; } }),
        straw: skin((X, Y, c, k) => { c.ramp = RAMP.straw; c.amb = 0.24 + hash(Y, X, k) * 0.2; if (hash(X >> 1, Y, k) > (X % 8 < 5 ? 0.9 : 0.3)) { c.ramp = RAMP.soil; c.amb = 0.4; } }),
      };
      shown.fill(-1); soil.clear(); plants.clear();
      for (let i = 0; i < CELLS; i++) this.show(i, STUBBLE, 0);
      fresh.clear(); scene.beds = this.beds;
    },
    /** care: Pflegebits und WEEDS. */
    show(i, state, step, care = 0) {
      const key = (care * 8 + state) * 4 + step;
      if (shown[i] === key) return;
      shown[i] = key; fresh.add(i);
      const [cx, cy] = cellAt(i), x = at.x + cx - 0.5, y = at.y + cy - 0.5;
      let s = 0, n = i * SLOTS;
      const rnd = () => hash(i, ++s, 17), end = n + SLOTS;
      put(soil, i, x, y, 0.012, 1, 0, 0, 0, 1, 0, 0, 0, 1, ...skins[state === STUBBLE && care & STRAW ? 'straw' : state === TILLED && care & FED ? 'fed' : state >= SOWN && care & WET && step < 3 ? 'wet' : Math.min(state, SOWN)][Math.floor(hash(i, 1, 5) * KINDS)]);
      const weeds = care & WEEDS ? 9 : 0;
      for (let k = 0; k < weeds; k++) { const a = k % 3, px = 0.3 + hash(i, k >> 1, 23) * 0.4; put(plants, n++, x + px, y + 0.2 + hash(i, k, 24) * 0.6, [7, 5, 4][a] + step * 2 + hash(i, k, 25) * 3, RAMP.leaf, a === 0 ? (i % 3 ? RAMP.blossom : RAMP.white) : 0, leans([0, 5, -5][a]), 0.16 + hash(i, k, 26) * 0.12, rnd(), 0, 0); }
      if (care & STRAW && state === STUBBLE) for (let k = 0; k < 12; k++) put(plants, n++, x + 0.1 + hash(i, k, 27) * 0.8, y + hash(i, k, 28), 2 + hash(i, k, 29) * 2, RAMP.straw, 0, leans((hash(i, k, 30) - 0.5) * 14), 0.3 + hash(i, k, 31) * 0.26, rnd(), 0, 0);
      if (state !== TILLED) grow(state === STUBBLE ? -1 : state - SOWN, step, rnd, (dx, dy, h, ramp, tone, bloom = 0, lean = 0) => { if (n < end) put(plants, n++, x + Math.max(0.02, Math.min(0.98, dx)), y + Math.max(0.02, Math.min(0.98, dy)), h, ramp, bloom, leans(lean), tone, rnd(), 0, 0); });
      while (n < end) put(plants, n++, x, y, 0, 0, 0, 0, 0, 0, 0, 0); // leerer Platz, der Shader überspringt ihn
    },
    /** Lädt geänderte Zellen in den Grafikspeicher. */
    flush(g) { if (fresh.size) g.sow(this.beds, fresh, SLOTS); fresh.clear(); },
  };
}
