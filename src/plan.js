// Siedlungsplan: zwei Dörfer um ihre Marktplätze, Höfe, Hafen und Leuchtturm.
// Liefert fertige Objekte und die belegten Flächen, um die sich Wege, Bäume und Gras herumlegen.
import { house } from './objects/house.js';
import { church, plaza, stall, table, well } from './objects/village.js';
import { acre, fence, hay, herd, shed, windmill } from './objects/farm.js';
import { boat, DECK, driftwood, gulls, lighthouse, pier } from './objects/harbor.js';
import { bakery, shop, smithy, townhall } from './objects/trades.js';
import { cabin, greenhouse, ruin, watermill, WHEEL } from './objects/outskirts.js';
import { DIRS, facing } from './kit.js';
import { cos, hypot, sin } from './exact.js';

export const VILLAGE = 18; // Radius des Dorfs
const PLAZA = 4.4;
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
    if (open && land.water(x, y) > 6 && Math.max(...at(0, 9).map(Math.abs)) < half - 1) spots.push({ x, y, out, sandy, roomy: [-12, -9, 9, 12].every((s) => land.coast(...at(s, 7)) < -3.8 && land.coast(...at(s, 11)) < -3.8) }); // roomy: Platz für beide Fischerboote
    break;
  }
  const close = spots.filter((s) => hypot(s.x - towns[0].x, s.y - towns[0].y) < 62), sandy = close.filter((s) => s.sandy < 0.05), wide = sandy.filter((s) => s.roomy), beaches = wide.length ? wide : sandy, shore = r.pick(beaches.length ? beaches : spots.sort((a, b) => a.sandy - b.sandy).slice(0, 3));
  // Der Steg beginnt dort, wo der Sand auf Deckhöhe liegt
  let up = 1;
  while (up < 5 && land.height(shore.x - shore.out[0] * up, shore.y - shore.out[1] * up) < DECK - 0.04) up += 0.05;
  const start = [shore.x - shore.out[0] * up, shore.y - shore.out[1] * up], harbor = pier({ x: start[0], y: start[1], out: shore.out, seed: r.int(1, 999) });
  const beside = (s, t) => [start[0] + shore.out[1] * s + shore.out[0] * t, start[1] - shore.out[0] * s + shore.out[1] * t];
  things.push(harbor);
  take(harbor.x, harbor.y, 9, 9, false);
  const gate = { x: start[0], y: start[1], w: -9, d: -9, door: start, out: shore.out.map((v) => -v) };
  for (const [s, t, paint, trip] of [[1.5, 5.6, 'paint', true], [-1.5, 7.2, 'timber', true], [-1.5, 4.9, 'leaf', false]]) {
    const [x, y] = beside(s, t), k = Math.sign(s), clear = (p) => land.coast(...beside(...p)) < -3.6;
    // Fischgrund: seitlich vor dem Steg, mit freiem Wasser auf dem ganzen Weg
    const out = trip && [13, 12, 11, 10, 9, 8].flatMap((a) => [15, 13.5, 12, 10.5].map((b) => [a * k, b])).find((g) => [0.25, 0.5, 0.75, 1].every((f) => clear([k * 6 + (g[0] - k * 6) * f, 8.5 + (g[1] - 8.5) * f])));
    const route = out && [[s, t], [k * 2.6, t + 0.5], [k * 4.6, 7.4], [k * 6, 8.5], out].map((p) => beside(...p));
    const b = boat({ x, y, heading: shore.out, paint, route, seed: r.int(1, 999) });
    things.push(b);
    if (route) { b.berth = [s, t]; posts.boats.push(b); }
  }
  { const [x, y] = beside(4, harbor.length + 0.6); things.push(boat({ x, y, heading: shore.out, sail: true, paint: 'paint', seed: 2 })); }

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
    if (inland < 2.4 || inland > 4.5 || land.steep(x, y) < 0.8 || land.water(x, y) < 5 || hypot(x - start[0], y - start[1]) < 16) continue;
    if (land.coast(x * 1.08, y * 1.08) > 0) continue; // Landzunge statt Bucht
    if (!best || q > best.q) best = { x, y, q };
  }
  if (best) add(lighthouse({ x: best.x, y: best.y, front: facing(best.x, best.y), seed: r.int(1, 6) })), take(best.x, best.y, 7, 7, false); // freie Sicht

  // --- Fischerhütten oberhalb des Strands ---
  for (let i = 0, set = 0; i < 900 && set < 2; i++) {
    const [x, y] = beside(r.span(-11, 11), r.span(-15, -7)), front = facing(x, y, ...beside(0, -6));
    const o = shed({ x, y, w: 2.4, d: 3, h: 1.5, front, paint: ['paint', 'timber'][set], roof: ['straw', 'slate'][set], barn: false, seed: r.int(1, 999) });
    if (away(x, y) > VILLAGE + 1 && fits(x, y, o.w, o.d, 1.6, 0.9)) { add(o); set++; }
  }

  // --- Burgruine über der Küste, die Ansprüche sinken mit der Zahl der Versuche ---
  for (let i = 0; i < 5000; i++) {
    const ease = i / 5000, a = r.span(0, 6.28), q = r.span(half * 0.4, half - 6), x = cos(a) * q, y = sin(a) * q, inland = land.inland(x, y);
    if (inland > 6 + ease * 12 || away(x, y) < VILLAGE + 5 || land.steep(x, y) < 0.7 - ease || (best && hypot(x - best.x, y - best.y) < 16) || hypot(x - start[0], y - start[1]) < 14 || !fits(x, y, 7, 7, 1.4, 1.2)) continue;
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
  const course = [];
  for (let i = 0; i < 180; i++) {
    const a = i / 180 * 2 * Math.PI, c = cos(a), s = sin(a);
    let q = (half + 7) / Math.max(Math.abs(c), Math.abs(s));
    while (q > 20 && land.coast(c * q, s * q) < -8.5 && hypot(c * q - harbor.to[0], s * q - harbor.to[1]) > 7) q -= 0.5;
    course.push(q);
  }
  for (let pass = 0; pass < 12; pass++) { const c = course.slice(); c.forEach((v, i) => { course[i] = Math.max(v, (c.at(i - 1) + v + c[(i + 1) % 180]) / 3); }); } // Kurs glätten, nie näher ans Land
  const points = course.map((q, i) => [cos(i / 90 * Math.PI) * q, sin(i / 90 * Math.PI) * q]);
  things.push(boat({ course: points, sail: true, paint: 'timber', seed: 3 }), boat({ course: points, sail: true, paint: 'leaf', seed: 14 }));
  things.push(gulls({ x: harbor.to[0], y: harbor.to[1], count: 5, seed: r.int(1, 999) }));
  if (best) things.push(gulls({ x: best.x * 1.04, y: best.y * 1.04, count: 5, seed: r.int(1, 999) }));
  for (let i = 0, set = 0; i < 6000 && set < 20; i++) {
    const x = r.span(-half, half), y = r.span(-half, half), d = land.coast(x, y);
    if (d < 1 || d > 3.6 || land.steep(x, y) > 0.1 || hypot(x - start[0], y - start[1]) < 4) continue;
    things.push(driftwood({ x, y, z: land.height(x, y), seed: r.int(1, 999) })); set++;
  }
  return { buildings, things, taken, trees, bare, harbor, gate, farms, posts };
}

function cottage(r, x, y, front, roofs) {
  const long = r.span(3.3, 4.1), deep = r.span(2.7, 3.1), ridge = r.pick(['x', 'y']);
  return house({
    x, y, w: ridge === 'x' ? long : deep, d: ridge === 'x' ? deep : long, ridge, floors: r.int(1, 2), front,
    roof: r.pick(roofs), smoke: r.next() < 0.6, seed: r.int(1, 9999),
  });
}
