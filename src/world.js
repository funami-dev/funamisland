// Die Welt: 9 x 9 Felder zu je 12 x 12 Kacheln, aus einem Startwert gewürfelt.
// x wächst nach Osten, y nach Süden, eine Einheit ist eine Kachel, (0, 0) ist die Mitte.
import { grass } from './objects/grass.js';
import { tree } from './objects/tree.js';
import { house } from './objects/house.js';
import { noise, rng } from './noise.js';

export const FIELDS = 9; // Felder je Kante
export const FIELD = 12; // Kacheln je Feld
export const HALF = FIELDS * FIELD / 2; // Weltrand ab Mitte

/** Feldarten: liefern die Objekte eines Feldes, Koordinaten relativ zur Feldmitte. */
const KINDS = {
  /** Das erste Haus mit seinem Baum, immer in der Mitte der Welt. */
  start: () => ({
    flowers: 0.35,
    trees: [{ x: -3.3, y: -0.6, size: 1.1, seed: 11 }],
    houses: [{ x: 2.1, y: -1.5, w: 4.2, d: 3.2, floors: 2, roof: 'tile', front: 'south', seed: 3 }],
  }),
  wiese: (r) => ({ flowers: r.span(0.4, 1.6), trees: scatter(r, r.int(0, 1), []) }),
  hain: (r) => ({ flowers: 0.4, trees: scatter(r, r.int(3, 4), []) }),
  wald: (r) => ({ flowers: 0.08, trees: scatter(r, r.int(7, 9), []) }),
  hof: (r) => {
    const h = randomHouse(r, r.span(-2, 2), r.span(-2, 2), 2);
    return { flowers: 0.4, houses: [h], trees: scatter(r, r.int(1, 3), [h]) };
  },
  dorf: (r) => {
    const houses = [[-3, -3], [3, -3], [-3, 3], [3, 3]]
      .map(([x, y]) => randomHouse(r, x + r.span(-0.3, 0.3), y + r.span(-0.3, 0.3), r.int(1, 2)));
    houses.splice(r.int(0, 3), 1); // ein Platz bleibt frei für einen Baum
    return { flowers: 0.25, houses, trees: scatter(r, 1, houses) };
  },
};

function randomHouse(r, x, y, floors) {
  const long = r.span(3.3, 4.1), deep = r.span(2.7, 3.1), ridge = r.pick(['x', 'y']);
  return {
    x, y, w: ridge === 'x' ? long : deep, d: ridge === 'x' ? deep : long, ridge, floors,
    roof: r.pick(['tile', 'tile', 'slate']), front: r.pick(['south', 'east', 'west', 'north']),
    smoke: r.next() < 0.6, seed: r.int(1, 9999),
  };
}

/** Bäume mit Abstand zueinander und zu Häusern verteilen. */
function scatter(r, count, houses) {
  const list = [];
  for (let tries = 0; list.length < count && tries < 80; tries++) {
    // Nur wenige Größen und Formen, damit sich Bäume ihre Geometrie teilen
    const t = { x: r.span(-4.8, 4.8), y: r.span(-4.8, 4.8), size: r.pick([0.7, 0.85, 1, 1.15]), seed: r.int(11, 14) };
    const free = list.every((o) => Math.hypot(o.x - t.x, o.y - t.y) > 1.5 * (o.size + t.size))
      && houses.every((h) => Math.hypot(Math.max(0, Math.abs(h.x - t.x) - h.w / 2), Math.max(0, Math.abs(h.y - t.y) - h.d / 2)) > 1.7 * t.size);
    if (free) list.push(t);
  }
  return list;
}

function chooseKind(r, col, row, shift) {
  if (col === 0 && row === 0) return 'start';
  // Rauschen statt reinem Würfeln: Wälder und Dörfer wachsen über mehrere Felder zusammen
  const wild = noise(col * 2.3 + shift, row * 2.3 + shift * 1.7);
  const settled = noise(col * 2.9 + shift * 0.6 + 40, row * 2.9 + 11);
  if (wild > 0.6) return 'wald';
  if (settled > 0.62) return 'dorf';
  return r.pick(['wiese', 'wiese', 'hain', 'hain', 'hof']);
}

/** Würfelt eine Welt. Gleicher Startwert ergibt dieselbe Welt. */
export function generate(seed) {
  const objects = [], half = (FIELDS - 1) / 2, shift = rng(seed)() * 32;
  for (let row = -half; row <= half; row++) for (let col = -half; col <= half; col++) {
    const next = rng(seed * 1009 + (row + half) * FIELDS + col + half);
    const r = {
      next,
      span: (a, b) => a + next() * (b - a),
      int: (a, b) => a + Math.floor(next() * (b - a + 1)),
      pick: (list) => list[Math.floor(next() * list.length)],
    };
    const kind = chooseKind(r, col, row, shift);
    const { flowers, trees = [], houses = [] } = KINDS[kind](r);
    const x = col * FIELD, y = row * FIELD, place = (o) => ({ ...o, x: o.x + x, y: o.y + y });
    const edges = [row === half && 'south', row === -half && 'north', col === half && 'east', col === -half && 'west'].filter(Boolean);
    objects.push(grass({ x, y, w: FIELD, d: FIELD, flowers, edges, seed: r.int(1, 1e6) }));
    objects.push(...trees.map((t) => tree(place(t))), ...houses.map((h) => house(place(h))));
  }
  return objects;
}
