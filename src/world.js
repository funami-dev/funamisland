// Die Welt: 9 x 9 Felder zu je 12 x 12 Kacheln, aus einem Startwert gewürfelt.
// x wächst nach Osten, y nach Süden, eine Einheit ist eine Kachel, (0, 0) ist die Mitte.
import { grass } from './objects/grass.js';
import { tree } from './objects/tree.js';
import { bridge, onBridge } from './objects/bridge.js';
import { villager } from './objects/villager.js';
import { ducks } from './objects/ducks.js';
import { fireflies } from './objects/fireflies.js';
import { lilies, rock } from './objects/shore.js';
import { SEA, terrain, WATER_DEPTH } from './terrain.js';
import { noise, rng } from './noise.js';
import { settle, VILLAGE } from './plan.js';
import { DECK } from './objects/harbor.js';

export const FIELDS = 9; // Felder je Kante
export const FIELD = 12; // Kacheln je Feld
export const HALF = FIELDS * FIELD / 2; // Rand der Felder ab Mitte, die Insel liegt darin

/** Feldarten der Wildnis: flowers sind Blumen je Kachel, grove die Zahl zufällig verteilter Bäume. */
const KINDS = {
  dorf: () => ({ flowers: 0.3, grove: 2 }),
  wiese: (r) => ({ flowers: r.span(0.4, 1.6), grove: r.int(0, 1) }),
  hain: (r) => ({ flowers: 0.4, grove: r.int(3, 4) }),
  wald: (r) => ({ flowers: 0.08, grove: r.int(7, 9) }),
};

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
  if (Math.hypot(col, row) * FIELD < VILLAGE) return 'dorf';
  // Rauschen statt reinem Würfeln: Wälder wachsen über mehrere Felder zusammen
  return noise(col * 2.3 + shift, row * 2.3 + shift * 1.7) > 0.52 ? 'wald' : r.pick(['wiese', 'wiese', 'hain', 'hain', 'hain']);
}

/** Würfelt eine Welt. Gleicher Startwert ergibt dieselbe Welt. */
export function generate(seed) {
  const half = (FIELDS - 1) / 2, shift = rng(seed)() * 32, land = terrain(seed, HALF);

  // 1. Dorf, Höfe, Hafen und Leuchtturm, dann Wege von jeder Tür zum Marktplatz
  const plan = settle(dice(seed * 1009 + 7), land), { buildings, harbor } = plan;
  land.connect([...buildings, plan.gate], plan.taken.filter((t) => t.solid), plan.plaza);
  const objects = [...land.bridges.map(bridge), ...buildings, ...plan.things, ...plan.trees.map(tree)];

  // 2. Wiese und Bäume in den Lücken
  for (let row = -half; row <= half; row++) for (let col = -half; col <= half; col++) {
    const r = dice(seed * 1013 + (row + half) * FIELDS + col + half), x = col * FIELD, y = row * FIELD;
    const { flowers, grove } = KINDS[chooseKind(r, col, row, shift)](r);
    const near = plan.taken.filter((t) => Math.abs(t.x - x) < 16 && Math.abs(t.y - y) < 16).map((t) => ({ ...t, x: t.x - x, y: t.y - y }));
    objects.push(grass({ x, y, w: FIELD, d: FIELD, flowers, land, bare: plan.bare, seed: r.int(1, 1e6) }));
    objects.push(...scatter(r, grove, near, land, x, y).map((t) => tree({ ...t, x: t.x + x, y: t.y + y })));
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
    if (d < -3.5 || d > 2 || (steep > 0.5 && d > 0) || land.water(x, y) < 1.5 || land.path(x, y) < 1.2 || Math.hypot(x - harbor.x, y - harbor.y) < 9 || r.next() > 0.12 + steep * 0.88) continue;
    objects.push(rock({ x, y, z: Math.max(-SEA, land.height(x, y)), size: r.span(0.25, 0.4 + steep * 0.6), seed: r.int(1, 999) }));
    set++;
  }
  for (let i = 0; i < 16; i++) {
    const a = r.span(0, 6.28), q = r.span(0.3, 1) * land.lake.size, x = land.lake.x + Math.cos(a) * q, y = land.lake.y + Math.sin(a) * q;
    if (land.water(x, y) < -1.4 && land.path(x, y) > 2) objects.push(lilies({ x, y, count: r.int(3, 7), seed: r.int(1, 999) }));
  }

  // 4. Leben
  const life = dice(seed * 13 + 1), walk = (points) => stride(points, land, harbor);
  for (const home of buildings) {
    if (life.next() > 0.85) continue;
    // Besucht wird eines der nächsten Gebäude
    const near = buildings.filter((h) => h !== home).sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y)).slice(0, 7);
    const points = land.route(home.door, life.pick(near).door);
    if (points) objects.push(villager({ route: walk(points), step: STEP, seed: life.int(1, 1e6) }));
  }
  // Fischer und Spaziergänger gehen bis ans Ende des Stegs
  const byShore = [...buildings].sort((a, b) => Math.hypot(a.x - harbor.x, a.y - harbor.y) - Math.hypot(b.x - harbor.x, b.y - harbor.y)).slice(0, 4);
  for (const home of byShore) {
    const points = land.route(home.door, plan.gate.door);
    if (points) objects.push(villager({ route: walk([...points, harbor.to]), step: STEP, seed: life.int(1, 1e6) }));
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
    r: FIELD * Math.SQRT1_2 + 3, h: 12, low: 5, objects: [],
  }));
  const cell = (v) => Math.max(0, Math.min(FIELDS - 1, Math.floor((v + HALF) / FIELD)));
  for (const o of objects) fields[cell(o.y) * FIELDS + cell(o.x)].objects.push(o);
  return fields;
}

const STEP = 0.25;
/** Teilt einen Linienzug in gleich lange Schritte und stellt ihn auf Boden, Brücken und Steg. */
function stride(points, land, pier) {
  const out = [];
  let rest = 0;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let s = rest;
    for (; s < len; s += STEP) out.push([a[0] + (b[0] - a[0]) * s / len, a[1] + (b[1] - a[1]) * s / len]);
    rest = s - len;
  }
  out.push(points.at(-1));
  return out.map((p) => {
    for (const b of land.bridges) { const q = onBridge(b, p); if (q) return q; }
    const t = (p[0] - pier.from[0]) * pier.out[0] + (p[1] - pier.from[1]) * pier.out[1], near = Math.hypot(p[0] - pier.x, p[1] - pier.y) < pier.length;
    return [...p, near && t > 0 ? DECK : land.height(...p)];
  });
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
