// Siedlungsplan: ein Dorf um den Marktplatz, ein bis zwei Höfe, Hafen und Leuchtturm.
// Liefert fertige Objekte und die belegten Flächen, um die sich Wege, Bäume und Gras herumlegen.
import { house } from './objects/house.js';
import { church, plaza, stall, table, well } from './objects/village.js';
import { acre, fence, hay, herd, shed, windmill } from './objects/farm.js';
import { boat, driftwood, gulls, lighthouse, pier } from './objects/harbor.js';
import { facing } from './kit.js';

export const VILLAGE = 18; // Radius des Dorfs
const PLAZA = 4.4;

export function settle(r, land) {
  const buildings = [], things = [], taken = [], trees = [], bare = [];
  const posts = { stalls: [0.8, 2.35, -0.8], boats: [], farms: [], inn: null }; // Orte für den Tagesablauf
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
    take(o.x, o.y, o.w, o.d);
    take(o.door[0] + o.out[0], o.door[1] + o.out[1], 1.8, 1.8, false); // vor der Tür bleibt Platz
    return o;
  };

  // --- Hafen: ein Strand mit freiem Wasser davor ---
  const spots = [];
  for (let a = 0; a < 6.28; a += 0.02) for (let q = 30; q < 60; q += 0.25) {
    const x = Math.cos(a) * q, y = Math.sin(a) * q;
    if (land.coast(x, y) > 0) continue;
    const e = 1.5, gx = land.coast(x - e, y) - land.coast(x + e, y), gy = land.coast(x, y - e) - land.coast(x, y + e), len = Math.hypot(gx, gy) || 1, out = [gx / len, gy / len];
    const side = [-out[1], out[0]], at = (s, t) => [x + side[0] * s + out[0] * t, y + side[1] * s + out[1] * t];
    const open = [-5, 0, 5].every((s) => land.coast(...at(s, 9)) < -5), sandy = [-3, 0, 3].reduce((m, s) => Math.max(m, land.steep(...at(s, -2))), 0);
    if (open && land.water(x, y) > 6 && Math.max(...at(0, 9).map(Math.abs)) < 52) spots.push({ x, y, out, sandy });
    break;
  }
  const beaches = spots.filter((s) => s.sandy < 0.05), shore = r.pick(beaches.length ? beaches : spots.sort((a, b) => a.sandy - b.sandy).slice(0, 3));
  // Der Steg beginnt dort, wo der Sand auf Deckhöhe liegt
  const start = [shore.x - shore.out[0] * 2.4, shore.y - shore.out[1] * 2.4], harbor = pier({ x: start[0], y: start[1], out: shore.out, seed: r.int(1, 999) });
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

  // --- Dorf ---
  things.push(plaza({ r: PLAZA }), well());
  take(0, 0, 1.4, 1.4);
  for (const [i, cloth] of ['tile', 'glass', 'yellow'].entries()) {
    const a = posts.stalls[i];
    const x = Math.cos(a) * 3.4, y = Math.sin(a) * 3.4;
    things.push(stall({ x, y, out: [-Math.cos(a), -Math.sin(a)], cloth, seed: r.int(1, 999) }));
    take(x, y, 1.3, 1.3);
  }
  take(0, 0, PLAZA * 2 + 1.2, PLAZA * 2 + 1.2, false); // rundherum bleibt es frei
  /** Sucht rund um den Marktplatz einen Bauplatz, von innen nach außen. */
  const near = (from, make) => {
    for (let i = 0; i < 700; i++) {
      const a = r.span(0, 6.28), q = from + i / 700 * (VILLAGE - from), x = Math.cos(a) * q, y = Math.sin(a) * q, o = make(x, y, facing(x, y));
      const free = Math.hypot(o.door[0] + o.out[0] * 1.2, o.door[1] + o.out[1] * 1.2) > PLAZA - 1 && !taken.some((t) => t.solid && Math.abs(t.x - o.door[0] - o.out[0]) < t.w / 2 + 1 && Math.abs(t.y - o.door[1] - o.out[1]) < t.d / 2 + 1);
      if (free && fits(o.x, o.y, o.w, o.d, 1.7)) return add(o);
    }
    return null;
  };
  // Die Kirche steht am liebsten im Norden, mit dem Portal zum Platz
  const nave = [[0, -9.6], [-9.6, 0], [9.6, 0], [0, 9.6]].map(([x, y]) => church({ x, y, front: facing(x, y), seed: r.int(1, 999) })).find((c) => fits(c.x, c.y, c.w, c.d, 0.8));
  if (nave) add(nave); else near(7.5, (x, y, front) => church({ x, y, front, seed: 5 }));
  const inn = posts.inn = near(8, (x, y, front) => house({ x, y, w: 5, d: 3.6, floors: 3, type: 'inn', front, ridge: front === 'south' || front === 'north' ? 'x' : 'y', seed: 21, ...(front === 'east' || front === 'west' ? { w: 3.6, d: 5 } : {}) })) ?? nave; // Gasthaus
  for (const s of [-1.75, 1.75]) { // Tische links und rechts der Tür
    const x = inn.door[0] + inn.out[1] * s + inn.out[0] * 0.8, y = inn.door[1] - inn.out[0] * s + inn.out[1] * 0.8;
    things.push(table({ x, y, out: inn.out })); take(x, y, 1.4, 1.4);
  }
  const first = near(8, (x, y) => house({ x, y, w: 4.2, d: 3.2, floors: 2, roof: 'tile', front: 'south', seed: 3 })); // das erste Haus der Insel
  if (first) for (const [dx, dy] of [[-3.8, 0.4], [3.8, 0.4], [-3.6, -1.6], [3.6, -1.6], [0, -3.6]]) {
    const x = first.x + dx, y = first.y + dy;
    if (Math.hypot(x, y) > PLAZA + 1.6 && fits(x, y, 1, 1, 1.1)) { trees.push({ x, y, size: 1.1, seed: 11 }); take(x, y, 1.6, 1.6); break; } // und sein Baum
  }
  for (let i = r.int(10, 13); i > 0; i--) near(8, (x, y, front) => cottage(r, x, y, front));

  // --- Leuchtturm: weit draußen auf einer Klippe ---
  let best = null;
  for (let i = 0; i < 4000; i++) {
    const a = r.span(0, 6.28), q = r.span(24, 54), x = Math.cos(a) * q, y = Math.sin(a) * q, inland = land.inland(x, y);
    if (inland < 2.4 || inland > 4.5 || land.steep(x, y) < 0.8 || land.water(x, y) < 5 || Math.hypot(x - start[0], y - start[1]) < 16) continue;
    if (land.coast(x * 1.15, y * 1.15) > 0) continue; // Landzunge statt Bucht
    if (!best || q > best.q) best = { x, y, q };
  }
  if (best) add(lighthouse({ x: best.x, y: best.y, front: facing(best.x, best.y), seed: r.int(1, 6) })), take(best.x, best.y, 7, 7, false); // freie Sicht

  // --- Fischerhütten oberhalb des Strands ---
  for (let i = 0, set = 0; i < 900 && set < 2; i++) {
    const [x, y] = beside(r.span(-11, 11), r.span(-15, -7)), front = facing(x, y, ...beside(0, -6));
    const o = shed({ x, y, w: 2.4, d: 3, h: 1.5, front, paint: ['paint', 'timber'][set], roof: ['straw', 'slate'][set], barn: false, seed: r.int(1, 999) });
    if (Math.hypot(x, y) > VILLAGE + 1 && fits(x, y, o.w, o.d, 1.6, 0.9)) { add(o); set++; }
  }

  // --- Ein bis zwei Höfe, weit weg vom Dorf ---
  const farms = [], wanted = r.int(1, 2);
  for (let i = 0; i < 6000 && farms.length < wanted; i++) {
    const ease = i / 6000, x = r.span(-42, 42), y = r.span(-42, 42), long = r.next() < 0.5, W = long ? 17 : 14, D = long ? 14 : 17;
    if (Math.hypot(x, y) < VILLAGE + 9 - ease * 3 || farms.some((f) => Math.hypot(f[0] - x, f[1] - y) < 26) || !fits(x, y, W, D, 1, 1.2 - ease)) continue;
    farms.push([x, y]);
    farm(x, y, long, farms.length === 1);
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
    const a = i / 180 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    let q = 61 / Math.max(Math.abs(c), Math.abs(s));
    while (q > 20 && land.coast(c * q, s * q) < -8.5 && Math.hypot(c * q - harbor.to[0], s * q - harbor.to[1]) > 7) q -= 0.5;
    course.push(q);
  }
  for (let pass = 0; pass < 12; pass++) { const c = course.slice(); c.forEach((v, i) => { course[i] = Math.max(v, (c.at(i - 1) + v + c[(i + 1) % 180]) / 3); }); } // Kurs glätten, nie näher ans Land
  const points = course.map((q, i) => [Math.cos(i / 90 * Math.PI) * q, Math.sin(i / 90 * Math.PI) * q]);
  things.push(boat({ course: points, sail: true, paint: 'timber', seed: 3 }), boat({ course: points, sail: true, paint: 'leaf', seed: 14 }));
  things.push(gulls({ x: harbor.to[0], y: harbor.to[1], count: 5, seed: r.int(1, 999) }));
  if (best) things.push(gulls({ x: best.x * 1.08, y: best.y * 1.08, count: 5, seed: r.int(1, 999) }));
  for (let i = 0, set = 0; i < 1500 && set < 9; i++) {
    const x = r.span(-54, 54), y = r.span(-54, 54), d = land.coast(x, y);
    if (d < 1 || d > 3.6 || land.steep(x, y) > 0.1 || Math.hypot(x - start[0], y - start[1]) < 4) continue;
    things.push(driftwood({ x, y, z: land.height(x, y), seed: r.int(1, 999) })); set++;
  }
  return { buildings, things, taken, trees, bare, harbor, gate, farms, posts, plaza: { x: 0, y: 0, r: PLAZA } };
}

function cottage(r, x, y, front) {
  const long = r.span(3.3, 4.1), deep = r.span(2.7, 3.1), ridge = r.pick(['x', 'y']);
  return house({
    x, y, w: ridge === 'x' ? long : deep, d: ridge === 'x' ? deep : long, ridge, floors: r.int(1, 2), front,
    roof: r.pick(['tile', 'tile', 'slate']), smoke: r.next() < 0.6, seed: r.int(1, 9999),
  });
}
