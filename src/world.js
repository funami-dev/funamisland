// Die Welt: 9 x 9 Felder zu je 12 x 12 Kacheln, aus einem Startwert gewürfelt.
// x wächst nach Osten, y nach Süden, eine Einheit ist eine Kachel, (0, 0) ist die Mitte.
import { grass } from './objects/grass.js';
import { tree } from './objects/tree.js';
import { house } from './objects/house.js';
import { bridge, onBridge } from './objects/bridge.js';
import { villager } from './objects/villager.js';
import { ducks } from './objects/ducks.js';
import { fireflies } from './objects/fireflies.js';
import { lilies, rock } from './objects/shore.js';
import { SEA, terrain, WATER_DEPTH } from './terrain.js';
import { noise, rng } from './noise.js';

export const FIELDS = 9; // Felder je Kante
export const FIELD = 12; // Kacheln je Feld
export const HALF = FIELDS * FIELD / 2; // Rand der Felder ab Mitte, die Insel liegt darin

/**
 * Feldarten: beschreiben ein Feld, Koordinaten relativ zur Feldmitte.
 * trees und houses stehen fest; grove ist die Anzahl zufällig verteilter Bäume.
 * Was im Wasser, an der Küste oder auf einem Weg landen würde, fällt weg.
 */
const KINDS = {
  /** Das erste Haus mit seinem Baum, immer in der Mitte der Welt. */
  start: () => ({
    flowers: 0.35,
    trees: [{ x: -3.3, y: -0.6, size: 1.1, seed: 11 }],
    houses: [{ x: 2.1, y: -1.5, w: 4.2, d: 3.2, floors: 2, roof: 'tile', front: 'south', seed: 3 }],
  }),
  wiese: (r) => ({ flowers: r.span(0.4, 1.6), grove: r.int(0, 1) }),
  hain: (r) => ({ flowers: 0.4, grove: r.int(3, 4) }),
  wald: (r) => ({ flowers: 0.08, grove: r.int(7, 9) }),
  hof: (r) => {
    const h = randomHouse(r, r.span(-2, 2), r.span(-2, 2), 2);
    return { flowers: 0.4, houses: [h], grove: r.int(1, 3) };
  },
  dorf: (r) => {
    const houses = [[-3, -3], [3, -3], [-3, 3], [3, 3]]
      .map(([x, y]) => randomHouse(r, x + r.span(-0.3, 0.3), y + r.span(-0.3, 0.3), r.int(1, 2)));
    houses.splice(r.int(0, 3), 1); // ein Platz bleibt frei für einen Baum
    return { flowers: 0.25, houses, grove: 1 };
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

const BEHIND = { north: 'south', south: 'north', east: 'west', west: 'east' };
/** Baut ein Haus; liegt vor der Tür schon die Küste, zeigt sie zur anderen Seite. */
function settle(plan, land) {
  const h = house(plan), [x, y] = [0, 1].map((k) => h.door[k] + h.out[k] * 2);
  return land.inland(x, y) > 2 ? h : house({ ...plan, front: BEHIND[plan.front] });
}

/** Bäume mit Abstand zueinander, zu Häusern, Wasser und Wegen verteilen. */
function scatter(r, count, houses, land, fx, fy) {
  const list = [];
  for (let tries = 0; list.length < count && tries < 80; tries++) {
    // Nur wenige Größen und Formen, damit sich Bäume ihre Geometrie teilen
    const t = { x: r.span(-4.8, 4.8), y: r.span(-4.8, 4.8), size: r.pick([0.7, 0.85, 1, 1.15]), seed: r.int(11, 14) };
    const free = list.every((o) => Math.hypot(o.x - t.x, o.y - t.y) > 1.5 * (o.size + t.size))
      && houses.every((h) => Math.hypot(Math.max(0, Math.abs(h.x - t.x) - h.w / 2), Math.max(0, Math.abs(h.y - t.y) - h.d / 2)) > 1.7 * t.size);
    if (free && land.inland(fx + t.x, fy + t.y) > t.size && land.water(fx + t.x, fy + t.y) > 0.5 * t.size + 0.3 && land.path(fx + t.x, fy + t.y) > 0.6 * t.size + 0.1) list.push(t);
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
  const half = (FIELDS - 1) / 2, shift = rng(seed)() * 32, land = terrain(seed, HALF), fields = [];

  // 1. Felder auswürfeln und Häuser setzen, nur auf trockenem Grund mit Platz bis zur Küste
  for (let row = -half; row <= half; row++) for (let col = -half; col <= half; col++) {
    const r = dice(seed * 1009 + (row + half) * FIELDS + col + half);
    const x = col * FIELD, y = row * FIELD;
    const plan = KINDS[chooseKind(r, col, row, shift)](r);
    const plans = (plan.houses ?? []).filter((h) => {
      const reach = Math.hypot(h.w, h.d) / 2;
      return land.water(x + h.x, y + h.y) > reach + 0.6 && land.inland(x + h.x, y + h.y) > reach + 2;
    });
    fields.push({ r, x, y, plan, plans, houses: plans.map((h) => settle({ ...h, x: h.x + x, y: h.y + y }, land)) });
  }

  // 2. Wege von Tür zu Tür, erst danach Bäume in die Lücken
  land.connect(fields.flatMap((f) => f.houses), fields.flatMap((f) => (f.plan.trees ?? []).map((t) => ({ x: t.x + f.x, y: t.y + f.y }))));
  const objects = land.bridges.map(bridge);
  for (const { r, x, y, plan, plans, houses } of fields) {
    const trees = [...(plan.trees ?? []), ...scatter(r, plan.grove ?? 0, plans, land, x, y)];
    objects.push(grass({ x, y, w: FIELD, d: FIELD, flowers: plan.flowers, land, seed: r.int(1, 1e6) }));
    objects.push(...trees.map((t) => tree({ ...t, x: t.x + x, y: t.y + y })), ...houses);
  }

  // 3. Felsen an Fluss, Quelle und Küste, Seerosen auf dem See
  const r = dice(seed * 7 + 3);
  for (const [x, y] of land.river) {
    const px = x + r.span(-2.4, 2.4), py = y + r.span(-2.4, 2.4), w = land.water(px, py), size = r.span(0.2, 0.5);
    const free = land.inland(px, py) > 0.6 && land.path(px, py) > 1.4;
    if (r.next() < 0.4 && free && w > -1 && w < 0.6) objects.push(rock({ x: px, y: py, z: w < 0 ? -WATER_DEPTH : 0, size, seed: r.int(1, 999) }));
  }
  const [sx, sy] = land.river[0];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + r.span(0, 0.6), px = sx + Math.cos(a) * 1.1, py = sy + Math.sin(a) * 1.1;
    if (land.water(px, py) > -0.6 && land.path(px, py) > 0.8) objects.push(rock({ x: px, y: py, size: r.span(0.3, 0.6), seed: r.int(1, 999) }));
  }
  for (let i = 0, set = 0; i < 4000 && set < 70; i++) { // vor Klippen viele und große, am Strand wenige
    const x = r.span(-HALF, HALF), y = r.span(-HALF, HALF), d = land.coast(x, y), steep = land.steep(x, y);
    if (d < -3.5 || d > 2 || (steep > 0.5 && d > 0) || land.water(x, y) < 1.5 || r.next() > 0.12 + steep * 0.88) continue;
    objects.push(rock({ x, y, z: Math.max(-SEA, land.height(x, y)), size: r.span(0.25, 0.4 + steep * 0.6), seed: r.int(1, 999) }));
    set++;
  }
  for (let i = 0; i < 16; i++) {
    const a = r.span(0, 6.28), q = r.span(0.3, 1) * land.lake.size, x = land.lake.x + Math.cos(a) * q, y = land.lake.y + Math.sin(a) * q;
    if (land.water(x, y) < -1.4 && land.path(x, y) > 2) objects.push(lilies({ x, y, count: r.int(3, 7), seed: r.int(1, 999) }));
  }

  // 4. Leben
  const life = dice(seed * 13 + 1), houses = fields.flatMap((f) => f.houses);
  for (const home of houses) {
    if (life.next() > 0.85) continue;
    // Besucht wird eines der nächsten Häuser
    const near = houses.filter((h) => h !== home).sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y)).slice(0, 6);
    const points = near.length && land.route(home.door, life.pick(near).door);
    if (points) objects.push(villager({ route: stride(points, land.bridges), step: STEP, seed: life.int(1, 1e6) }));
  }
  const { x: lx, y: ly, size } = land.lake;
  objects.push(
    ducks({ x: lx, y: ly, radius: size * 0.55, adults: 2, chicks: 4, seed: life.int(1, 999) }),
    ducks({ x: lx, y: ly, radius: size * 0.3, adults: 2, seed: life.int(1, 999) }),
  );
  for (let i = 0; i < 260; i++) { // Glühwürmchen mögen Ufer und Waldränder, keine Wege
    const x = life.span(-HALF + 3, HALF - 3), y = life.span(-HALF + 3, HALF - 3), w = land.water(x, y);
    const shady = objects.some((o) => o.kind === 'tree' && Math.hypot(o.x - x, o.y - y) < 3.5);
    if (w > 0.3 && land.inland(x, y) > 0.5 && land.path(x, y) > 1 && (w < 3 || (shady && life.next() < 0.45))) objects.push(fireflies({ x, y, count: life.int(5, 8), seed: life.int(1, 1e6) }));
  }
  return { objects, land, fields: group(objects) };
}

/** Ordnet die Objekte den Feldern zu, damit unsichtbare Felder gar nicht erst gezeichnet werden. */
function group(objects) {
  const fields = Array.from({ length: FIELDS * FIELDS }, (_, i) => ({
    x: (i % FIELDS - (FIELDS - 1) / 2) * FIELD, y: (Math.floor(i / FIELDS) - (FIELDS - 1) / 2) * FIELD,
    r: FIELD * Math.SQRT1_2 + 3, h: 8, low: 5, objects: [],
  }));
  const cell = (v) => Math.max(0, Math.min(FIELDS - 1, Math.floor((v + HALF) / FIELD)));
  for (const o of objects) fields[cell(o.y) * FIELDS + cell(o.x)].objects.push(o);
  return fields;
}

const STEP = 0.25;
/** Teilt einen Linienzug in gleich lange Schritte und hebt ihn auf die Brücken. */
function stride(points, bridges) {
  const out = [];
  let rest = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let s = rest;
    for (; s < len; s += STEP) out.push([a[0] + (b[0] - a[0]) * s / len, a[1] + (b[1] - a[1]) * s / len]);
    rest = s - len;
  }
  out.push(points.at(-1));
  return out.map((p) => { for (const b of bridges) { const q = onBridge(b, p); if (q) return q; } return [...p, 0]; });
}

function dice(seed) {
  const next = rng(seed);
  return {
    next,
    span: (a, b) => a + next() * (b - a),
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
  };
}
