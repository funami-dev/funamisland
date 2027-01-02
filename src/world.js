// Die Welt: 19 x 19 Felder zu je 12 x 12 Kacheln, aus einem Startwert gewürfelt.
// x wächst nach Osten, y nach Süden, eine Einheit ist eine Kachel, (0, 0) ist die Mitte.
import { grass } from './objects/grass.js';
import { tree } from './objects/tree.js';
import { bridge, onBridge } from './objects/bridge.js';
import { room } from './objects/room.js';
import { populate } from './routine.js';
import { festoon } from './objects/feast.js';
import { pets } from './pets.js';
import { ducks } from './objects/ducks.js';
import { timetable } from './ferry.js';
import { voyage } from './trader.js';
import { tradeship } from './objects/trader.js';
import { fireflies } from './objects/fireflies.js';
import { lookouts } from './objects/rest.js';
import { gardens } from './objects/garden.js';
import { fauna } from './fauna.js';
import { lilies, rock } from './objects/shore.js';
import { SEA, terrain, WATER_DEPTH } from './terrain.js';
import { noise, rng } from './noise.js';
import { settle, townAt } from './plan.js';
import { DECK } from './objects/harbor.js';
import { cos, hypot, sin } from './exact.js';
import { D as DEEP, locate, W as WIDE } from './estate.js';
import { estate } from './objects/estate.js';
import { crops } from './objects/crops.js';
import { bales, machines } from './objects/machines.js';

export const FIELDS = 19; // Felder je Kante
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
    const free = list.every((o) => hypot(o.x - t.x, o.y - t.y) > 1.5 * (o.size + t.size))
      && houses.every((h) => hypot(Math.max(0, Math.abs(h.x - t.x) - h.w / 2), Math.max(0, Math.abs(h.y - t.y) - h.d / 2)) > 1.7 * t.size);
    if (free && land.inland(fx + t.x, fy + t.y) > t.size && land.water(fx + t.x, fy + t.y) > 0.5 * t.size + 0.3 && land.path(fx + t.x, fy + t.y) > 0.6 * t.size + 0.1) list.push(t);
  }
  return list;
}

function chooseKind(r, col, row, shift, land) {
  if (townAt(land.towns, col * FIELD, row * FIELD)) return 'dorf';
  // Rauschen statt reinem Würfeln: Wälder wachsen über mehrere Felder zusammen
  return noise(col * 2.3 + shift, row * 2.3 + shift * 1.7) > 0.52 ? 'wald' : r.pick(['wiese', 'wiese', 'hain', 'hain', 'hain']);
}

/** Würfelt eine Welt. Gleicher Startwert ergibt dieselbe Welt. */
export function generate(seed) {
  const half = (FIELDS - 1) / 2, shift = rng(seed)() * 32, land = terrain(seed, HALF);

  // 1. Dorf, Höfe, Hafen und Leuchtturm, dann Wege von jeder Tür zum Marktplatz
  const plan = settle(dice(seed * 1009 + 7), land), { buildings } = plan;
  land.connect([...plan.buildings, ...plan.gates, ...(plan.posts.camp ? [plan.posts.camp] : [])], plan.taken.filter((t) => t.solid));
  // Das Gut kommt nach allem anderen, so bleiben Häuser und Wege, wo sie sind
  const gut = locate(land, plan.taken, HALF);
  const plot = gut && { kind: 'estate', x: gut.x, y: gut.y, w: WIDE, d: DEEP, r: hypot(WIDE, DEEP) / 2 };
  if (gut) {
    land.attach(gut.gate, plot);
    plan.taken.push(plot);
  }
  const manor = gut ? estate(gut) : [];
  plan.bare.push(...manor.filter((o) => o.bare));
  for (const b of buildings) b.room = room(b);
  const objects = [...land.bridges.map(bridge), ...buildings, ...plan.things, ...(gut ? [plot] : []), ...plan.trees.map(tree)];

  // 2. Wiese und Bäume in den Lücken
  for (let row = -half; row <= half; row++) for (let col = -half; col <= half; col++) {
    const r = dice(seed * 1013 + (row + half) * FIELDS + col + half), x = col * FIELD, y = row * FIELD;
    const { flowers, grove } = KINDS[chooseKind(r, col, row, shift, land)](r);
    const near = plan.taken.filter((t) => Math.abs(t.x - x) < 11 + t.w / 2 && Math.abs(t.y - y) < 11 + t.d / 2).map((t) => ({ ...t, x: t.x - x, y: t.y - y }));
    objects.push(grass({ x, y, w: FIELD, d: FIELD, flowers, land, bare: plan.bare, seed: r.int(1, 1e6) }));
    objects.push(...scatter(r, grove, near, land, x, y).map((t) => tree({ ...t, x: t.x + x, y: t.y + y })));
  }

  // 3. Felsen an Fluss, Quelle und Küste, Seerosen auf dem See
  const r = dice(seed * 7 + 3), piers = plan.things.filter((o) => o.kind === 'pier');
  for (const [x, y] of land.river) {
    const px = x + r.span(-2.4, 2.4), py = y + r.span(-2.4, 2.4), w = land.water(px, py), size = r.span(0.2, 0.5);
    const free = land.inland(px, py) > 0.6 && land.path(px, py) > 1.4;
    if (r.next() < 0.4 && free && w > -1 && w < 0.6) objects.push(rock({ x: px, y: py, z: w < 0 ? -WATER_DEPTH : 0, size, seed: r.int(1, 999) }));
  }
  const [sx, sy] = land.river[0];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + r.span(0, 0.6), px = sx + cos(a) * 1.1, py = sy + sin(a) * 1.1;
    if (land.water(px, py) > -0.6 && land.path(px, py) > 0.8) objects.push(rock({ x: px, y: py, size: r.span(0.3, 0.6), seed: r.int(1, 999) }));
  }
  for (let i = 0, set = 0; i < 14000 && set < 150; i++) { // vor Klippen viele und große, am Strand wenige
    const x = r.span(-HALF, HALF), y = r.span(-HALF, HALF), d = land.coast(x, y), steep = land.steep(x, y);
    if (d < -3.5 || d > 2 || (steep > 0.5 && d > 0) || land.water(x, y) < 1.5 || land.path(x, y) < 1.2 || piers.some((p) => hypot(x - p.x, y - p.y) < 9) || r.next() > 0.12 + steep * 0.88) continue;
    objects.push(rock({ x, y, z: Math.max(-SEA, land.height(x, y)), size: r.span(0.25, 0.4 + steep * 0.6), seed: r.int(1, 999) }));
    set++;
  }
  for (let i = 0; i < 16; i++) {
    const a = r.span(0, 6.28), q = r.span(0.3, 1) * land.lake.size, x = land.lake.x + cos(a) * q, y = land.lake.y + sin(a) * q;
    if (land.water(x, y) < -1.4 && land.path(x, y) > 2) objects.push(lilies({ x, y, count: r.int(3, 7), seed: r.int(1, 999) }));
  }

  // 4. Leben
  const life = dice(seed * 13 + 1);
  objects.push(...populate(plan, land, (p) => stand(p, land, plan.piers), seed));
  const { x: lx, y: ly, size } = land.lake;
  objects.push(
    ducks({ x: lx, y: ly, radius: size * 0.55, adults: 2, chicks: 4, seed: life.int(1, 999) }),
    ducks({ x: lx, y: ly, radius: size * 0.3, adults: 2, seed: life.int(1, 999) }),
  );
  const within = (x, y) => gut && Math.abs(x - gut.x) < WIDE / 2 && Math.abs(y - gut.y) < DEEP / 2;
  for (let i = 0; i < 1000; i++) { // Glühwürmchen mögen Ufer und Waldränder, keine Wege
    const x = life.span(-HALF + 3, HALF - 3), y = life.span(-HALF + 3, HALF - 3), w = land.water(x, y);
    const shady = objects.some((o) => o.kind === 'tree' && hypot(o.x - x, o.y - y) < 3.5);
    if (!within(x, y) && w > 0.3 && land.inland(x, y) > 0.5 && land.path(x, y) > 1 && (w < 3 || (shady && life.next() < 0.45))) objects.push(fireflies({ x, y, count: life.int(5, 8), seed: life.int(1, 1e6) }));
  }
  objects.push(...land.towns.map(festoon));
  objects.push(...pets(plan, land, (p) => stand(p, land, plan.piers), seed));
  objects.push(...lookouts(dice(seed * 1021 + 3), land, objects, HALF, 24)); // zuletzt, damit sich sonst nichts verschiebt
  const beds = gardens(buildings, land, objects);
  objects.push(...beds); plan.bare.push(...beds); // dort wächst kein Gras
  const beasts = fauna(dice(seed * 1031 + 5), land, objects, HALF);
  objects.push(...beasts); plan.bare.push(...beasts.flatMap((o) => (o.hills ?? []).map(([x, y, s]) => ({ x, y, w: s * 1.6, d: s * 1.6 }))));
  objects.push(tradeship({ plan: voyage(plan.piers, land, plan.ferry && timetable(plan.ferry)), seed }));
  if (gut) objects.push(...manor, crops(gut), ...machines(gut), bales(gut)); // beweglich, zählen nicht zur Prüfsumme
  if (gut) gut.mills = buildings.filter((o) => o.type === 'mill').map((o) => [...o.door]); // dorthin bringt man Weizen
  return { objects, land, fields: group(objects), gate: plan.gate.door, towns: land.towns, ferry: plan.ferry, gut };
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

/** Stellt einen Punkt auf Boden, Brücke oder Steg. */
function stand(p, land, piers) {
  for (const b of land.bridges) { const q = onBridge(b, p); if (q) return q; }
  const planks = piers.some(({ from, out, length }) => {
    const dx = p[0] - from[0], dy = p[1] - from[1], t = dx * out[0] + dy * out[1], s = Math.abs(dx * out[1] - dy * out[0]);
    return t > 0 && t < length + 2 && s < 2.5;
  });
  return [p[0], p[1], planks ? DECK : land.height(p[0], p[1])];
}

function dice(seed) {
  const next = rng(seed);
  return {
    next,
    span: (a, b) => a + next() * (b - a),
    int: (a, b) => a + Math.floor(next() * (b - a + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
    shuffle: (list) => { for (let i = list.length - 1; i > 0; i--) { const k = Math.floor(next() * (i + 1)); [list[i], list[k]] = [list[k], list[i]]; } return list; },
  };
}
