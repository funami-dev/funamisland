// Siedlungsplan: zwei Dörfer um ihre Marktplätze, Höfe, Hafen und Leuchtturm.
// Liefert fertige Objekte und die belegten Flächen, um die sich Wege, Bäume und Gras herumlegen.
import { house } from './objects/house.js';
import { church, plaza, stall, table, well } from './objects/village.js';
import { acre, fence, hay, herd, shed, windmill } from './objects/farm.js';
import { boat, DECK, driftwood, ferryboat, gulls, lighthouse, pier } from './objects/harbor.js';
import { bakery, shop, smithy, townhall } from './objects/trades.js';
import { museum } from './objects/museum.js';
import { cabin, greenhouse, ruin, watermill, WHEEL } from './objects/outskirts.js';
import { FLEET, timetable } from './ferry.js';
import { DIRS, facing } from './kit.js';
import { cos, hypot, sin } from './exact.js';

export const VILLAGE = 18; // Radius des Dorfs
const PLAZA = 4.4, PIER = 9.5; // Radius der Marktplätze, Länge der Stege
const STALLS = [0.8, 2.35, -0.8]; // Winkel der Marktstände
/** Das Dorf, zu dem eine Stelle gehört, sonst undefined. */
export const townAt = (towns, x, y, reach = VILLAGE) => towns.find((t) => hypot(t.x - x, t.y - y) < reach);

export function settle(r, land) {
  const buildings = [], things = [], taken = [], trees = [], bare = [];
  const { towns, half } = land, posts = { towns: [], boats: [], farms: [], camp: null }; // Orte für den Tagesablauf
  const nearest = (x, y) => towns.reduce((a, b) => (hypot(b.x - x, b.y - y) < hypot(a.x - x, a.y - y) ? b : a)), away = (x, y) => { const t = nearest(x, y); return hypot(t.x - x, t.y - y); };
  /** Belegt eine Fläche; solid heißt, dass auch Wege außen herum müssen. */
  const take = (x, y, w, d, solid = true) => { taken.push({ x, y, w, d, solid }); };
  /** Ist das Rechteck frei, trocken und eben? gap ist der Abstand zu allem anderen. */
  const fits = (x, y, w, d, gap = 1.4, edge = 1.6) => {
    if (taken.some((t) => Math.abs(t.x - x) < (t.w + w) / 2 + gap && Math.abs(t.y - y) < (t.d + d) / 2 + gap)) return false;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const px = x + i * w / 4, py = y + j * d / 4;
      if (land.inland(px, py) < edge || land.water(px, py) < 1.1) return false;
    }
    return true;
  };
  const add = (o) => {
    buildings.push(o);
    if (o.type === 'smithy') bare.push(o); // der Boden ist zu sehen
    take(o.x, o.y, o.w, o.d);
    take(o.door[0] + o.out[0], o.door[1] + o.out[1], 1.8, 1.8, false); // vor der Tür bleibt Platz
    return o;
  };

  // --- Hafen: ein Strand mit freiem Wasser davor ---
  const spots = [];
  for (let a = 0; a < 6.28; a += 0.02) for (let q = half * 0.55; q < half + 6; q += 0.25) {
    const x = cos(a) * q, y = sin(a) * q;
    if (land.coast(x, y) > 0) continue;
    const e = 1.5, gx = land.coast(x - e, y) - land.coast(x + e, y), gy = land.coast(x, y - e) - land.coast(x, y + e), len = hypot(gx, gy) || 1, out = [gx / len, gy / len];
    const side = [-out[1], out[0]], at = (s, t) => [x + side[0] * s + out[0] * t, y + side[1] * s + out[1] * t];
    const open = [-5, 0, 5].every((s) => land.coast(...at(s, 9)) < -5), sandy = [-3, 0, 3].reduce((m, s) => Math.max(m, land.steep(...at(s, -2))), 0);
    if (open && land.water(x, y) > 6 && Math.max(...at(0, 9).map(Math.abs)) < half - 1) spots.push({ x, y, out, sandy, roomy: [-8, -6, 6, 8].every((s) => land.coast(...at(s, 5)) < -3.6 && land.coast(...at(s, 7)) < -3.6) }); // roomy: Platz für beide Fischerboote
    break;
  }
  /** Kurs rund um die Insel: für jede Richtung so nah wie erlaubt, geglättet und dabei nie näher ans Land. */
  const lane = (depth, out, least) => {
    const list = Array.from({ length: 180 }, (_, i) => {
      const c = cos(i / 90 * Math.PI), s = sin(i / 90 * Math.PI);
      let q = (half + out) / Math.max(Math.abs(c), Math.abs(s));
      while (q > 20 && land.coast(c * q, s * q) < -depth) q -= 0.5;
      return least ? Math.max(q, least[i] + 5) : q;
    });
    for (let pass = 0; pass < 12; pass++) { const c = list.slice(); c.forEach((v, i) => { list[i] = Math.max(v, (c.at(i - 1) + v + c[(i + 1) % 180]) / 3); }); }
    return list;
  };
  const onLane = (list) => list.map((q, i) => [cos(i / 90 * Math.PI) * q, sin(i / 90 * Math.PI) * q]);
  const inner = lane(10, 8), ring = onLane(inner);
  /** Was gäbe ein Steg an diesem Strand her? Anfang des Stegs, Liegeplatz der Fähre und Fischgründe. */
  const survey = (shore) => {
    let up = 1; // der Steg beginnt dort, wo der Sand auf Deckhöhe liegt
    while (up < 5 && land.height(shore.x - shore.out[0] * up, shore.y - shore.out[1] * up) < DECK - 0.04) up += 0.05;
    const start = [shore.x - shore.out[0] * up, shore.y - shore.out[1] * up], { out } = shore;
    const beside = (s, t) => [start[0] + out[1] * s + out[0] * t, start[1] - out[0] * s + out[1] * t];
    const berth = beside(0, PIER + 2.8), round = -berth[1] * out[1] - berth[0] * out[0] < 0 ? -1 : 1; // Fahrtrichtung: mit wachsendem Winkel
    return { ...shore, start, beside, berth, line: [-7, -3.5, 0, 3.5, 7].map((s) => beside(s * round, PIER + 2.8)) };
  };
  /** Strecke der Fähre über beide Liegeplätze, null wenn sie irgendwo zu eng oder zu eckig wird. */
  const track = (docks, gap) => {
    let points = ring.filter((p) => docks.every((d) => hypot(p[0] - d.berth[0], p[1] - d.berth[1]) > gap));
    for (const d of docks) { // die Punkte am Steg an der Lücke einsetzen
      const hole = points.reduce((a, p, i) => { const q = points[(i + 1) % points.length], v = hypot(p[0] - d.line[0][0], p[1] - d.line[0][1]) + hypot(q[0] - d.line[4][0], q[1] - d.line[4][1]); return v < a[0] ? [v, i] : a; }, [Infinity, 0])[1];
      points = [...points.slice(0, hole + 1), ...d.line, ...points.slice(hole + 1)];
    }
    for (let pass = 0; pass < 2; pass++) points = points.flatMap((p, i) => { const q = points[(i + 1) % points.length]; return [0.25, 0.75].map((k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }); // Ecken abrunden
    const fixed = points.map((p) => docks.some((d) => hypot(p[0] - d.berth[0], p[1] - d.berth[1]) < 5));
    for (let pass = 0; pass < 60; pass++) points = points.map((p, i) => { // Übergänge glätten, ohne dem Land nahe zu kommen
      if (fixed[i]) return p;
      const a = points.at(i - 1), b = points[(i + 1) % points.length], q = [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
      return land.coast(...q) < -5 || land.coast(...q) < land.coast(...p) ? q : p;
    });
    const good = points.every((p, i) => {
      const a = points.at(i - 1), b = points[(i + 1) % points.length], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]];
      return land.coast(...p) < -3.4 && u[0] * v[0] + u[1] * v[1] > 0.85 * hypot(...u) * hypot(...v);
    });
    return good ? points : null;
  };
  const beaches = (town) => { const sandy = spots.filter((s) => s.sandy < 0.2 && hypot(s.x - town.x, s.y - town.y) < 66); return r.shuffle(sandy).sort((a, b) => b.roomy - a.roomy).map(survey); };
  const havens = beaches(towns[0]), far = beaches(towns[1]);
  let shore = havens[0] ?? survey(spots.sort((a, b) => a.sandy - b.sandy)[0]), landing = null, course = null;
  search: for (const a of havens.slice(0, 24)) for (const b of far.slice(0, 12)) {
    if (hypot(a.x - b.x, a.y - b.y) > 60 && (course = track([a, b], 17) ?? track([a, b], 28) ?? track([a, b], 40))) { shore = a; landing = b; break search; }
  }
  const { start, beside } = shore, harbor = pier({ x: start[0], y: start[1], out: shore.out, length: PIER, seed: r.int(1, 999) });
  things.push(harbor);
  take(harbor.x, harbor.y, 9, 9, false);
  const piers = [harbor];
  let ferry = null, gate2 = null;
  if (landing) { // zweiter Steg beim zweiten Dorf und die Fähren dazwischen
    const quay = pier({ x: landing.start[0], y: landing.start[1], out: landing.out, length: PIER, seed: r.int(1, 999) });
    gate2 = { x: quay.from[0], y: quay.from[1], w: -9, d: -9, door: quay.from, out: landing.out.map((v) => -v) };
    ferry = { points: course, berths: [shore.berth, landing.berth], docks: [harbor.to, quay.to] };
    const table = timetable(ferry);
    things.push(quay, ...Array.from({ length: FLEET }, (_, index) => ferryboat({ table, index })));
    take(quay.x, quay.y, 9, 9, false);
    piers.push(quay);
  }
  const gate = { x: start[0], y: start[1], w: -9, d: -9, door: start, out: shore.out.map((v) => -v) };
  for (const [s, t, paint, trip] of [[1.5, 5.6, 'paint', true], [-1.5, 7.2, 'timber', true], [-1.5, 4.9, 'leaf', false]]) {
    const [x, y] = beside(s, t), k = Math.sign(s), clear = (p) => land.coast(...beside(...p)) < -3.6;
    // Fischgrund: seitlich vor dem Steg, mit freiem Wasser auf dem ganzen Weg
    const out = trip && [13, 12, 11, 10, 9, 8].flatMap((a) => [9, 8.2, 7.4].map((b) => [a * k, b])).find((g) => [0.25, 0.5, 0.75, 1].every((f) => clear([k * 6 + (g[0] - k * 6) * f, 7.8 + (g[1] - 7.8) * f])));
    const route = out && [[s, t], [k * 2.6, t + 0.5], [k * 4.6, 7.4], [k * 6, 7.8], out].map((p) => beside(...p));
    const b = boat({ x, y, heading: shore.out, paint, route, seed: r.int(1, 999) });
    things.push(b);
    if (route) { b.berth = [s, t]; posts.boats.push(b); }
  }
  { const [x, y] = beside(4, harbor.length - 1.6); things.push(boat({ x, y, heading: shore.out, sail: true, paint: 'paint', seed: 2 })); }

  const quays = landing ? [start, landing.start] : [start];

  // --- Dörfer ---
  towns.forEach(village);
  function village(town, index) {
    const { x: tx, y: ty } = town;
    town.r = PLAZA;
    const main = index === 0, post = { stalls: STALLS, inn: null };
    posts.towns.push(post);
    things.push(plaza({ x: tx, y: ty, r: PLAZA }), well({ x: tx, y: ty }));
    take(tx, ty, 1.4, 1.4);
    for (const [i, cloth] of (main ? ['tile', 'glass', 'yellow'] : ['leaf', 'blossom', 'timber']).entries()) {
      const a = STALLS[i];
      const x = tx + cos(a) * 3.4, y = ty + sin(a) * 3.4;
      things.push(stall({ x, y, out: [-cos(a), -sin(a)], cloth, seed: r.int(1, 999) }));
      take(x, y, 1.3, 1.3);
    }
    take(tx, ty, PLAZA * 2 + 1.2, PLAZA * 2 + 1.2, false); // rundherum bleibt es frei
    /** Sucht rund um den Marktplatz einen Bauplatz, von innen nach außen. */
    const near = (from, make) => {
      for (let i = 0; i < 700; i++) {
        const a = r.span(0, 6.28), q = from + i / 700 * (VILLAGE - from), x = tx + cos(a) * q, y = ty + sin(a) * q, o = make(x, y, facing(x, y, tx, ty));
        const free = hypot(o.door[0] + o.out[0] * 1.2 - tx, o.door[1] + o.out[1] * 1.2 - ty) > PLAZA - 1 && !taken.some((t) => t.solid && Math.abs(t.x - o.door[0] - o.out[0]) < t.w / 2 + 1 && Math.abs(t.y - o.door[1] - o.out[1]) < t.d / 2 + 1);
        if (free && fits(o.x, o.y, o.w, o.d, 1.7)) return add(o);
      }
      return null;
    };
    // Die Kirche steht am liebsten im Norden, mit dem Portal zum Platz
    const nave = [[0, -9.6], [-9.6, 0], [9.6, 0], [0, 9.6]].map(([x, y]) => church({ x: tx + x, y: ty + y, front: facing(x, y), seed: r.int(1, 999) })).find((c) => fits(c.x, c.y, c.w, c.d, 0.8));
    if (nave) add(nave); else near(7.5, (x, y, front) => church({ x, y, front, seed: 5 }));
    const inn = post.inn = near(8, (x, y, front) => house({ x, y, w: 5, d: 3.6, floors: 3, type: 'inn', front, ridge: front === 'south' || front === 'north' ? 'x' : 'y', seed: main ? 21 : 22, ...(front === 'east' || front === 'west' ? { w: 3.6, d: 5 } : {}) })) ?? nave; // Gasthaus
    for (const s of [-1.75, 1.75]) { // Tische links und rechts der Tür
      const x = inn.door[0] + inn.out[1] * s + inn.out[0] * 0.8, y = inn.door[1] - inn.out[0] * s + inn.out[1] * 0.8;
      things.push(table({ x, y, out: inn.out })); take(x, y, 1.4, 1.4);
    }
    const first = main && near(8, (x, y) => house({ x, y, w: 4.2, d: 3.2, floors: 2, roof: 'tile', front: 'south', seed: 3 })); // das erste Haus der Insel
    if (first) for (const [dx, dy] of [[-3.8, 0.4], [3.8, 0.4], [-3.6, -1.6], [3.6, -1.6], [0, -3.6]]) {
      const x = first.x + dx, y = first.y + dy;
      if (hypot(x - tx, y - ty) > PLAZA + 1.6 && fits(x, y, 1, 1, 1.1)) { trees.push({ x, y, size: 1.1, seed: 11 }); take(x, y, 1.6, 1.6); break; } // und sein Baum
    }
    for (const [make, from] of main ? [[townhall, 7.5], [shop, 7.5], [bakery, 8], [smithy, 9]] : [[shop, 7.5], [bakery, 8]]) { const seed = r.int(1, 999); near(from, (x, y, front) => make({ x, y, front, seed })); }
    for (let i = main ? r.int(8, 10) : r.int(6, 8); i > 0; i--) near(8, (x, y, front) => cottage(r, x, y, front, main ? ['tile', 'tile', 'slate'] : ['slate', 'slate', 'straw']));
  }

  // --- Leuchtturm: weit draußen auf einer Klippe ---
  let best = null;
  for (let i = 0; i < 6000; i++) {
    const a = r.span(0, 6.28), q = r.span(half * 0.5, half), x = cos(a) * q, y = sin(a) * q, inland = land.inland(x, y);
    if (inland < 2.4 || inland > 4.5 || land.steep(x, y) < 0.8 || land.water(x, y) < 5 || quays.some((q) => hypot(x - q[0], y - q[1]) < 16)) continue;
    if (land.coast(x * 1.08, y * 1.08) > 0) continue; // Landzunge statt Bucht
    if (!best || q > best.q) best = { x, y, q };
  }
  if (best) add(lighthouse({ x: best.x, y: best.y, front: facing(best.x, best.y), seed: r.int(1, 6) })), take(best.x, best.y, 7, 7, false); // freie Sicht

  // --- Fischerhütten oberhalb des Strands ---
  for (let i = 0, set = 0; i < 900 && set < 2; i++) {
    const [x, y] = beside(r.span(-11, 11), r.span(-15, -7)), front = facing(x, y, ...beside(0, -6));
    const o = shed({ x, y, w: 2.4, d: 3, h: 1.5, front, paint: ['paint', 'timber'][set], roof: ['straw', 'slate'][set], barn: false, seed: r.int(1, 999) });
    const dry = [0.2, 0.4, 0.6, 0.8].every((k) => land.water(x + (start[0] - x) * k, y + (start[1] - y) * k) > 0.5); // auf der Hafenseite des Flusses
    if (dry && away(x, y) > VILLAGE + 1 && fits(x, y, o.w, o.d, 1.6, 0.9)) { add(o); set++; }
  }

  // --- Burgruine über der Küste, die Ansprüche sinken mit der Zahl der Versuche ---
  for (let i = 0; i < 5000; i++) {
    const ease = i / 5000, a = r.span(0, 6.28), q = r.span(half * 0.4, half - 6), x = cos(a) * q, y = sin(a) * q, inland = land.inland(x, y);
    if (inland > 6 + ease * 12 || away(x, y) < VILLAGE + 5 || land.steep(x, y) < 0.7 - ease || (best && hypot(x - best.x, y - best.y) < 16) || quays.some((q) => hypot(x - q[0], y - q[1]) < 14) || !fits(x, y, 7, 7, 1.4, 1.2)) continue;
    const o = ruin({ x, y, front: facing(x, y), seed: r.int(1, 999) });
    things.push(o); posts.camp = o; take(x, y, o.w, o.d); take(x + o.out[0] * 1.5, y + o.out[1] * 1.5, 10, 10, false); // frei von Bäumen
    break;
  }

  // --- Wassermühle: Rückwand am Ufer, wo der Fluss gerade läuft ---
  const flow = land.flow, mills = [];
  land.river.forEach(([rx, ry], i) => {
    if (i < 10 || i > land.river.length - 3 || away(rx, ry) < VILLAGE + 2) return;
    for (const side of [1, -1]) {
      const out = flow[0] ? [0, side] : [side, 0], front = Object.keys(DIRS).find((k) => DIRS[k][0] === out[0] && DIRS[k][1] === out[1]);
      let edge = 0;
      while (edge < 4 && land.water(rx + out[0] * edge, ry + out[1] * edge) < 0.2) edge += 0.1;
      const at = (s, t) => [rx + flow[0] * s + out[0] * (edge + t), ry + flow[1] * s + out[1] * (edge + t)]; // s flussab, t landeinwärts
      const wet = Math.max(...[-WHEEL.r * 0.8, 0, WHEEL.r * 0.8].map((s) => land.water(...at(s, -WHEEL.y)))), dry = Math.min(...[-1.9, 0, 1.9].flatMap((s) => [0.05, 1.6, 3.2].map((t) => land.water(...at(s, t)) - (t > 1 ? 0.6 : 0))));
      const [x, y] = at(0, 1.6);
      if (edge < 4 && wet < -0.12 && dry > 0.02 && land.inland(x, y) > 3 && !taken.some((t) => Math.abs(t.x - x) < t.w / 2 + 4 && Math.abs(t.y - y) < t.d / 2 + 4)) mills.push({ x, y, front, wheel: at(0, -WHEEL.y) });
    }
  });
  if (mills.length) {
    const { x, y, front, wheel } = r.pick(mills);
    add(watermill({ x, y, front, flow, seed: r.int(1, 999) })); take(...wheel, 3, 3);
    take(wheel[0] * 2 - x, wheel[1] * 2 - y, 9, 9, false); // vom anderen Ufer sieht man das Rad
  }

  // --- Drei bis vier Höfe, abseits der Dörfer, aber in Laufweite ---
  const farms = [], wanted = r.int(3, 4);
  for (let i = 0; i < 6000 && farms.length < wanted; i++) {
    const ease = i / 6000, x = r.span(-half + 12, half - 12), y = r.span(-half + 12, half - 12), long = r.next() < 0.5, W = long ? 17 : 14, D = long ? 14 : 17;
    if (away(x, y) < VILLAGE + 9 - ease * 3 || away(x, y) > 46 || farms.filter((f) => nearest(...f) === nearest(x, y)).length > 1 || farms.some((f) => hypot(f[0] - x, f[1] - y) < 26) || !fits(x, y, W, D, 1, 1.2 - ease)) continue;
    farms.push([x, y]);
    farm(x, y, long, farms.length % 2 === 1);
  }
  // Gewächshaus beim Hof, Blockhaus in der Wildnis mit eigenem Wäldchen
  const seek = (cx, cy, from, to, w, d, make) => {
    for (let i = 0; i < 3000; i++) {
      const a = r.span(0, 6.28), q = r.span(from, from + (to - from) * (0.3 + i / 3000)), x = cx + cos(a) * q, y = cy + sin(a) * q;
      if (away(x, y) > VILLAGE + 3 && Math.max(Math.abs(x), Math.abs(y)) < half - 6 && fits(x, y, w, d, 1.5)) return add(make(x, y));
    }
    return null;
  };
  if (farms.length) posts.farms.at(-1).glass = seek(...farms.at(-1), 9, 20, 4.4, 4.4, (x, y) => greenhouse({ x, y, front: facing(x, y, ...farms.at(-1)), seed: r.int(1, 999) }));
  { const o = posts.farms.at(-1)?.glass; if (o) take(o.x, o.y, 10, 10, false); }
  for (const town of towns) {
    const lodge = seek(town.x, town.y, 24, 46, 9, 9, (x, y) => cabin({ x, y, front: facing(x, y, town.x, town.y), seed: r.int(1, 999) }));
    if (lodge) for (let i = 0, set = 0; i < 200 && set < 9; i++) {
      const a = r.span(0, 6.28), q = r.span(6.5, 9), x = lodge.x + cos(a) * q, y = lodge.y + sin(a) * q, ahead = (x - lodge.x) * lodge.out[0] + (y - lodge.y) * lodge.out[1];
      if (ahead > 0 && Math.abs((x - lodge.x) * lodge.out[1] - (y - lodge.y) * lodge.out[0]) < 4) continue; // Blick und Weg zur Tür bleiben frei
      if (fits(x, y, 1, 1, 0.9)) { trees.push({ x, y, size: r.pick([0.85, 1, 1.15]), seed: r.int(11, 14) }); take(x, y, 1.6, 1.6); set++; }
    }

    if (lodge) take(lodge.x + lodge.out[0] * 2, lodge.y + lodge.out[1] * 2, 10, 10, false);
  }

  /** Ein Hof: oben Haus, Scheune, Mühle, unten Acker und Weide. long tauscht die Achsen. */
  function farm(cx, cy, long, mill) {
    const at = (a, b) => (long ? [cx + a, cy + b] : [cx + b, cy + a]), span = (w, d) => (long ? { w, d } : { w: d, d: w }), front = long ? 'south' : 'east';
    const put = (a, b) => { const [x, y] = at(a, b); return { x, y }; };
    const home = add(house({ ...put(-5.4, -4), ...span(4.6, 3.4), floors: 1, roof: 'straw', front, ridge: long ? 'x' : 'y', seed: r.int(1, 999) }));
    add(shed({ ...put(0.2, -4), front, seed: r.int(1, 999) }));
    if (mill) { const m = add(windmill({ ...put(6, -4), front, seed: r.int(1, 6) })); take(m.x, m.y, 6.5, 6.5, false); }
    else { const p = put(5.6, -4); things.push(hay({ ...p, seed: 3 })); take(p.x, p.y, 2.4, 2.4); }
    const p = put(3, -1.8); things.push(hay({ ...p, seed: r.int(1, 99) })); take(p.x, p.y, 2, 2);
    const fields = [], crops = r.next() < 0.5 ? ['wheat', 'cabbage'] : ['wheat', 'pumpkin'];
    for (const [a, w, crop] of [[-5.9, 4.6, crops[0]], [-1.1, 4.2, crops[1]]]) {
      const o = { ...put(a, 3.6), ...span(w, 5.8), crop, seed: r.int(1, 999) };
      things.push(acre(o)); take(o.x, o.y, o.w, o.d); bare.push(o); fields.push(o);
    }
    posts.farms.push({ house: home, fields });
    const pen = { ...put(5, 3.6), ...span(6.2, 5.8) };
    things.push(fence({ ...pen, gate: long ? 'north' : 'west' }), herd({ ...pen, count: r.int(3, 4), kind: mill ? 'cow' : 'sheep', seed: r.int(1, 999) }));
    take(pen.x, pen.y, pen.w, pen.d);
  }

  // --- Küste: Segler, Möwen, Treibholz ---
  const points = onLane(lane(14.5, 13, inner)); // Segler halten Abstand zur Fähre
  things.push(boat({ course: points, sail: true, paint: 'timber', seed: 3 }), boat({ course: points, sail: true, paint: 'leaf', seed: 14 }));
  things.push(gulls({ x: harbor.to[0], y: harbor.to[1], count: 5, seed: r.int(1, 999) }));
  if (best) things.push(gulls({ x: best.x * 1.04, y: best.y * 1.04, count: 5, seed: r.int(1, 999) }));
  for (let i = 0, set = 0; i < 6000 && set < 20; i++) {
    const x = r.span(-half, half), y = r.span(-half, half), d = land.coast(x, y);
    if (d < 1 || d > 3.6 || land.steep(x, y) > 0.1 || quays.some((q) => hypot(x - q[0], y - q[1]) < 4)) continue;
    things.push(driftwood({ x, y, z: land.height(x, y), seed: r.int(1, 999) })); set++;
  }
  // --- Zwei leere Häuser je Dorf, zuletzt, damit sich sonst wenig verschiebt. Alle sind gleich groß (SPACE in home.js) ---
  for (const { x: tx, y: ty } of towns) for (let i = 0, set = 0; i < 6000 && set < 2; i++) {
    const a = r.span(0, 6.28), q = 7.5 + i % 3000 / 3000 * (VILLAGE - 8), x = tx + cos(a) * q, y = ty + sin(a) * q, front = facing(x, y, tx, ty), wide = front === 'south' || front === 'north';
    if (i < 3000 && (front === 'north' || front === 'west')) continue; // am liebsten mit Tür und Schild zum Betrachter
    const o = house({ x, y, w: wide ? 4.8 : 3.4, d: wide ? 3.4 : 4.8, ridge: wide ? 'x' : 'y', front, type: 'home', roof: set ? 'slate' : 'tile', seed: r.int(1, 9999) });
    const [ax, ay] = [o.door[0] + o.out[0], o.door[1] + o.out[1]];
    if (hypot(ax - tx, ay - ty) < PLAZA || taken.some((t) => t.solid && Math.abs(t.x - ax) < t.w / 2 + 1 && Math.abs(t.y - ay) < t.d / 2 + 1) || !fits(x, y, o.w, o.d, 1.1)) continue;
    add(o); set++;
    take(ax + o.out[0] * 1.6, ay + o.out[1] * 1.6, 7, 7, false); // Haus und Schild sollen auffallen
    take(x + 2, y + 2, 7, 7, false);
  }

  // --- Museum: am Rand des ersten Dorfs, sonst beim zweiten. Zuletzt, damit sich die übrigen Nummern nicht verschieben ---
  search: for (const { x: tx, y: ty } of towns) for (let i = 0; i < 9000; i++) {
    const a = r.span(0, 6.28), q = 8 + i % 4500 / 4500 * (VILLAGE + 8), x = tx + cos(a) * q, y = ty + sin(a) * q, front = facing(x, y, tx, ty);
    if (i < 4500 && (front === 'north' || front === 'west')) continue;
    const o = museum({ x, y, front, seed: 7 }), ax = o.door[0] + o.out[0] * 1.2, ay = o.door[1] + o.out[1] * 1.2;
    if (hypot(ax - tx, ay - ty) < PLAZA || taken.some((t) => t.solid && Math.abs(t.x - ax) < t.w / 2 + 1.2 && Math.abs(t.y - ay) < t.d / 2 + 1.2) || !fits(x, y, o.w, o.d, 1.2)) continue;
    add(o); take(ax + o.out[0] * 1.8, ay + o.out[1] * 1.8, 7, 7, false); take(x + 2.5, y + 2.5, 8, 8, false);
    break search;
  }
  return { buildings, things, taken, trees, bare, harbor, piers, gate, gates: gate2 ? [gate, gate2] : [gate], ferry, farms, posts };
}

function cottage(r, x, y, front, roofs) {
  const long = r.span(3.3, 4.1), deep = r.span(2.7, 3.1), ridge = r.pick(['x', 'y']);
  return house({
    x, y, w: ridge === 'x' ? long : deep, d: ridge === 'x' ? deep : long, ridge, floors: r.int(1, 2), front,
    roof: r.pick(roofs), smoke: r.next() < 0.6, seed: r.int(1, 9999),
  });
}
