// Wo man laufen kann: ein feines Raster aus Gelände und Hindernissen, dazu Wegsuche für Klicks.
import { onBridge } from './objects/bridge.js';
import { DECK } from './objects/harbor.js';
import { SEA } from './terrain.js';
import { CELL, HALF, N } from './grid.js';
import { hypot } from './exact.js';

const ROUND = { well: 0.8, stall: 0.8, table: 0.85, hay: 0.8, bench: 0.5 }; // runde Hindernisse nach Art
const STEP_UP = 0.3; // höchste Stufe, die man nimmt

/** Prüfsumme einer Insel über alles, was fest steht, und die Lauffläche. Gleiche Summe heißt gleiche Insel. */
export function fingerprint(objects, bits) {
  let h = 0x811c9dc5;
  const eat = (bytes) => { for (const b of bytes) h = Math.imul(h ^ b, 0x01000193); };
  for (const o of objects) if (!['boat', 'villager', 'pet', 'garden', 'wild', 'machine', 'crops', 'bales', 'rack'].includes(o.kind)) eat(new Uint8Array(Float64Array.of(o.x, o.y, o.r).buffer));
  eat(bits);
  return h >>> 0;
}

/** start ist ein Punkt, von dem aus alles Begehbare erreichbar sein muss. */
export function walkable(objects, land, start) {
  const piers = objects.filter((o) => o.kind === 'pier'), bridges = land.bridges;
  const buildings = objects.filter((o) => o.kind === 'house'), trees = objects.filter((o) => o.kind === 'tree');

  /** Bretter unter den Füßen: Höhe von Brücke oder Steg, sonst null. */
  function boards(x, y, margin = 0.12) {
    for (const b of bridges) { const q = onBridge(b, [x, y]); if (q && hypot(q[0] - x, q[1] - y) < 0.58 - margin) return q[2]; }
    for (const pier of piers) {
      const dx = x - pier.from[0], dy = y - pier.from[1], t = dx * pier.out[0] + dy * pier.out[1], s = Math.abs(dx * pier.out[1] - dy * pier.out[0]), L = pier.length;
      if (t > -0.1 && t < L + 1.5 - margin && s < (t < L + margin ? 0.65 : pier.head / 2) - margin) return DECK;
    }
    return null;
  }
  const height = (x, y) => boards(x, y, 0) ?? land.height(x, y);

  const open = new Uint8Array(N * N), level = new Float32Array(N * N);
  const cellOf = (x, y) => { const i = Math.floor((x + HALF) / CELL), j = Math.floor((y + HALF) / CELL); return i < 1 || j < 1 || i > N - 2 || j > N - 2 ? 0 : j * N + i; };
  const center = (c) => [(c % N + 0.5) * CELL - HALF, (Math.floor(c / N) + 0.5) * CELL - HALF];
  for (let c = 0; c < N * N; c++) {
    const [x, y] = center(c), coast = land.coast(x, y);
    if (coast < -14) continue;
    level[c] = land.height(x, y);
    // Zu steil sind Klippen, zu nass Meer, Fluss und See
    open[c] = coast > 0.15 && land.water(x, y) > 0.12 && Math.abs(land.height(x + 0.2, y) - land.height(x - 0.2, y)) + Math.abs(land.height(x, y + 0.2) - land.height(x, y - 0.2)) < 0.5 ? 1 : 0;
  }
  const near = (x, y, r, f) => {
    const i0 = Math.floor((x - r + HALF) / CELL), i1 = Math.ceil((x + r + HALF) / CELL), j0 = Math.floor((y - r + HALF) / CELL), j1 = Math.ceil((y + r + HALF) / CELL);
    for (let j = Math.max(0, j0); j < Math.min(N, j1); j++) for (let i = Math.max(0, i0); i < Math.min(N, i1); i++) f(j * N + i, ...center(j * N + i));
  };
  for (const b of [...piers, ...bridges.map((b) => ({ x: (b.a[0] + b.b[0]) / 2, y: (b.a[1] + b.b[1]) / 2, r: hypot(b.a[0] - b.b[0], b.a[1] - b.b[1]) / 2 + 1 }))]) {
    near(b.x, b.y, b.r + 1, (c, x, y) => { const z = boards(x, y); if (z !== null) { open[c] = 1; level[c] = z; } });
  }
  const block = (x, y, r) => near(x, y, r, (c, px, py) => { if (hypot(px - x, py - y) < r) open[c] = 0; });
  for (const o of objects) {
    if (ROUND[o.kind]) block(o.x, o.y, ROUND[o.kind]);
    else if (o.solid) block(o.x, o.y, o.solid);
    else if (o.kind === 'tree') block(o.x, o.y, 0.1 + o.r * 0.15);
    else if (o.kind === 'rock') block(o.x, o.y, 0.1 + o.r * 0.5);
    else if (o.type === 'mill' || o.type === 'lighthouse') block(o.x, o.y, o.w / 2 + 0.2);
    else if (o.kind === 'house') near(o.x, o.y, o.r + 0.5, (c, x, y) => { if (Math.abs(x - o.x) < o.w / 2 + 0.22 && Math.abs(y - o.y) < o.d / 2 + 0.22 && !o.room?.free(x, y)) open[c] = 0; });
    else if (o.rails) for (const [ax, ay, bx, by] of o.rails) for (let t = 0; t <= 1; t += 0.1) block(ax + (bx - ax) * t, ay + (by - ay) * t, o.thick ?? 0.2);
  }
  for (const { from, out, length: L } of piers) for (const [s, t, r] of [[-1.7, L + 1, 0.4], [-1.25, L + 1.1, 0.4], [1.55, L + 0.32, 0.35]]) block(from[0] + out[1] * s + out[0] * t, from[1] - out[0] * s + out[1] * t, r); // Fracht

  const SIDES = [-1, 1, -N, N], ALL = [...SIDES, -N - 1, -N + 1, N - 1, N + 1];
  /** Sucht rundum die nächste Zelle, für die test gilt. */
  function closest(from, test) {
    const seen = new Uint8Array(N * N), queue = [from];
    seen[from] = 1;
    for (const c of queue) {
      if (test(c)) return c;
      for (const d of SIDES) { const k = c + d; if (k > N && k < N * N - N && !seen[k]) { seen[k] = 1; queue.push(k); } }
    }
    return from;
  }
  // Nur was vom Start aus zu Fuß erreichbar ist, bleibt offen
  const home = closest(cellOf(...start), (c) => open[c]), reach = new Uint8Array(N * N), queue = [home];
  reach[home] = 1;
  for (const c of queue) for (const d of SIDES) { const k = c + d; if (open[k] && !reach[k] && Math.abs(level[k] - level[c]) < STEP_UP) { reach[k] = 1; queue.push(k); } }

  let shut = null; // Zellen unter Maschinen: Wer schon darin steht, kommt noch heraus
  const free = (x, y) => { const c = cellOf(x, y); return reach[c] === 1 && !shut?.has(c); };
  /** Sperrt, was covers(x, y) bedeckt; list: Maschinen {x, y}, r: so weit reichen sie. */
  const park = (list, r) => { shut = new Set(); for (const o of list) near(o.x, o.y, r, (c, x, y) => { if (reach[c] && o.covers(x, y)) shut.add(c); }); if (!shut.size) shut = null; };
  /** Darf man von a nach b, höchstens eine Zelle weiter? */
  const pass = (ax, ay, bx, by) => (free(bx, by) || (reach[cellOf(bx, by)] === 1 && shut?.has(cellOf(ax, ay)))) && Math.abs(level[cellOf(bx, by)] - level[cellOf(ax, ay)]) < STEP_UP;
  /** In welchem Innenraum liegt die Stelle? null heißt draußen. */
  const roomAt = (x, y) => buildings.find((o) => o.room && Math.abs(x - o.x) < o.w / 2 && Math.abs(y - o.y) < o.d / 2 && o.room.within(x, y))?.room ?? null;
  /** Nächste begehbare Stelle, ohne dabei auf die andere Seite einer Hauswand zu geraten. */
  const nearest = (x, y) => {
    if (free(x, y)) return [x, y];
    const lim = HALF - 1, cl = (v) => Math.max(-lim, Math.min(lim, v)), room = roomAt(x, y);
    return center(closest(cellOf(cl(x), cl(y)), (c) => reach[c] && !shut?.has(c) && roomAt(...center(c)) === room));
  };
  let space = null; // Abstand jeder Zelle zum nächsten Hindernis in Kacheln, für Maschinen
  function measure() {
    space = new Float32Array(N * N).fill(99);
    const drive = (c) => { const [x, y] = center(c); return boards(x, y, 0) === null && land.inland(x, y) > 0.2; };
    for (let c = 0; c < N * N; c++) if (!reach[c] || !drive(c)) space[c] = 0;
    for (const o of objects) { // in Häuser und über Beete fährt man nicht
      if (o.kind === 'house') near(o.x, o.y, o.r + 0.5, (c, x, y) => { if (Math.abs(x - o.x) < o.w / 2 + 0.2 && Math.abs(y - o.y) < o.d / 2 + 0.2) space[c] = 0; });
      else if (o.kind === 'garden') near(o.x, o.y, hypot(o.w, o.d) / 2, (c, x, y) => { if (Math.abs(x - o.x) < o.w / 2 && Math.abs(y - o.y) < o.d / 2) space[c] = 0; });
    }
    const a = CELL, b = CELL * 1.414;
    for (let c = N + 1; c < N * N - N - 1; c++) if (space[c]) space[c] = Math.min(space[c], space[c - 1] + a, space[c - N] + a, space[c - N - 1] + b, space[c - N + 1] + b);
    for (let c = N * N - N - 2; c > N; c--) if (space[c]) space[c] = Math.min(space[c], space[c + 1] + a, space[c + N] + a, space[c + N + 1] + b, space[c + N - 1] + b);
  }
  /** Wie viel Platz ist rund um eine Stelle für eine Maschine? */
  const clear = (x, y) => { if (!space) measure(); return space[cellOf(x, y)]; };
  /** Weg für eine Maschine, die rundum need Kacheln braucht, um avoid {x, y, r} herum. Kommt sie nicht hin, endet er so nah wie möglich. */
  function haul(a, b, need, avoid = []) {
    if (![...a, ...b].every(Number.isFinite)) return [];
    if (!space) measure();
    const shy = (x, y) => avoid.some((o) => hypot(o.x - x, o.y - y) < o.r + need);
    const ok = (c) => space[c] >= need && !(avoid.length && shy(...center(c))), from = closest(cellOf(...a), ok), to = closest(cellOf(...b), ok), gx = to % N, gy = Math.floor(to / N);
    const prev = new Map([[from, -1]]), far = (c) => hypot(c % N - gx, Math.floor(c / N) - gy);
    const cost = new Map([[from, 0]]); // nur jede zweite Zelle, das reicht für grobe Wege und bleibt schnell
    let best = from;
    const heap = [[far(from), from]];
    const push = (f, c) => { let i = heap.push([f, c]) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; heap[i] = heap[p]; i = p; } heap[i] = [f, c]; };
    const pop = () => { const top = heap[0], last = heap.pop(); if (!heap.length) return top; let i = 0; for (;;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= last[0]) break; heap[i] = heap[k]; i = k; } heap[i] = last; return top; };
    while (heap.length) {
      const [f, c] = pop(), g = cost.get(c);
      if (f > g + far(c) + 0.01) continue;
      if (far(c) < far(best)) best = c;
      if (far(best) < 2.9) break;
      for (const d of ALL) {
        const k = c + d * 2;
        if (k < N || k >= N * N - N || !ok(k) || !ok(c + d)) continue;
        const next = g + (Math.abs(d) !== 1 && Math.abs(d) !== N ? 2.83 : 2) * (space[k] < need + 0.5 ? 1.3 : 1);
        if (next < (cost.get(k) ?? Infinity) - 1e-4) { cost.set(k, next); prev.set(k, c); push(next + far(k), k); }
      }
    }
    const cells = [];
    for (let c = best; c !== -1; c = prev.get(c)) cells.unshift(center(c));
    const wide = (p, q) => { const n = Math.ceil(hypot(q[0] - p[0], q[1] - p[1]) / 0.15); for (let i = 1; i <= n; i++) { const m = [p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n]; if (clear(...m) < need || shy(...m)) return false; } return true; };
    const out = [];
    for (let i = 0; i < cells.length - 1;) { let j = cells.length - 1; while (j > i + 1 && !wide(cells[i], cells[j])) j = j - i > 40 ? i + ((j - i) >> 1) : j - 1; out.push(cells[j]); i = j; }
    if (far(best) < 3 && clear(...b) >= need && !shy(...b)) out.splice(out.length ? -1 : 0, 1, b);
    return out;
  }
  function straight(a, b) {
    const len = hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(len / 0.1);
    let p = a;
    for (let i = 1; i <= n; i++) { const q = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]; if (!pass(...p, ...q)) return false; p = q; }
    return true;
  }

  /** Weg von a nach b als Knickpunkte (A*, danach begradigt). */
  function find(a, b) {
    const from = cellOf(...nearest(...a)), end = nearest(...b), to = cellOf(...end);
    const cost = new Float32Array(N * N).fill(Infinity), prev = new Int32Array(N * N), heap = [], gx = to % N, gy = Math.floor(to / N);
    const guess = (c) => { const dx = Math.abs(c % N - gx), dy = Math.abs(Math.floor(c / N) - gy); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    const push = (f, c) => { let i = heap.length; heap.push([f, c]); while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; heap[i] = heap[p]; i = p; } heap[i] = [f, c]; };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (!heap.length) return top;
      let i = 0;
      for (;;) { let k = i * 2 + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= last[0]) break; heap[i] = heap[k]; i = k; }
      heap[i] = last;
      return top;
    };
    cost[from] = 0; push(guess(from), from);
    while (heap.length) {
      const [f, c] = pop();
      if (c === to) break;
      if (f > cost[c] + guess(c) + 0.01) continue;
      for (const d of ALL) {
        const k = c + d;
        if (!reach[k] || (shut?.has(k) && !shut.has(c)) || Math.abs(level[k] - level[c]) >= STEP_UP) continue;
        const slant = Math.abs(d) !== 1 && Math.abs(d) !== N;
        if (slant) { const side = Math.abs(d) === N + 1 ? Math.sign(d) : -Math.sign(d); if (!reach[c + side] || !reach[k - side]) continue; } // nicht um Ecken schneiden
        const next = cost[c] + (slant ? 1.414 : 1);
        if (next < cost[k] - 1e-4) { cost[k] = next; prev[k] = c; push(next + guess(k), k); }
      }
    }
    if (cost[to] === Infinity) return [];
    const cells = [end];
    for (let c = prev[to]; c !== from && to !== from; c = prev[c]) cells.unshift(center(c));
    const out = [];
    let at = a, i = 0;
    while (i < cells.length) { // so weit wie möglich geradeaus
      let j = i;
      for (let k = Math.min(cells.length - 1, i + 160); k > i; k -= Math.max(1, (k - i) >> 3)) if (straight(at, cells[k])) { j = k; break; }
      out.push(at = cells[j]); i = j + 1;
    }
    return out;
  }

  const bays = objects.filter((o) => o.kind === 'bay'), roofed = (o, x, y, z) => z > 1.9 && z < o.h && Math.abs(x - o.x) < o.w / 2 && Math.abs(y - o.y) < o.d / 2;
  const inside = (o, x, y, z) => z > 0 && z < o.h * 0.6 && Math.abs(x - o.x) < o.w / 2 && Math.abs(y - o.y) < o.d / 2;
  /** Worauf zeigt ein Sehstrahl? p ist sein Punkt auf Höhe 0, F die Richtung zur Kamera. Häuser führen hinein, inside ist der Raum, in dem man gerade steht. */
  function pick(p, F, current = null) {
    let at = p;
    // Drinnen zählt auch, was vor der hinteren Wand steht oder an ihr hängt
    if (current) for (let z = 0; z < current.high; z += 0.05) { const q = [p[0] + F[0] / F[2] * z, p[1] + F[1] / F[2] * z]; if (current.within(...q)) return q; }
    for (let z = 6; z > -SEA; z -= 0.08) {
      at = [p[0] + F[0] / F[2] * z, p[1] + F[1] / F[2] * z];
      const hit = buildings.find((o) => o !== current?.owner && inside(o, ...at, z));
      if (hit?.room) return hit.room.entry;
      if (hit) return [hit.door[0] + hit.out[0] * 0.8, hit.door[1] + hit.out[1] * 0.8];
      if (z <= height(...at)) break;
    }
    return at;
  }
  /** Steht etwas zwischen dem Punkt und der Kamera? */
  function hidden([x, y, z], F, open) {
    if (open?.within(x, y)) return false;
    for (let t = 0.3; z + F[2] * t < 6; t += 0.25) { const q = [x + F[0] * t, y + F[1] * t, z + F[2] * t]; if (buildings.some((o) => inside(o, ...q)) || bays.some((o) => roofed(o, ...q))) return true; }
    return trees.some((o) => {
      const s = o.r / 2.4, d = [o.x - x, o.y - y, 3.5 * s - z], along = d[0] * F[0] + d[1] * F[1] + d[2] * F[2];
      return along > 0 && hypot(d[0] - F[0] * along, d[1] - F[1] * along, d[2] - F[2] * along) < 1.6 * s;
    });
  }
  /** Begehbare Zellen als Bits, damit prüft der Server die Schritte. */
  function bits() {
    const out = new Uint8Array(Math.ceil(N * N / 8));
    for (let c = 0; c < N * N; c++) if (reach[c]) out[c >> 3] |= 1 << (c & 7);
    return out;
  }
  /** Misst ein Haus neu aus, nachdem sich seine Einrichtung geändert hat. */
  function refit(o) {
    const cells = [];
    near(o.x, o.y, o.r + 0.5, (c, x, y) => { if (Math.abs(x - o.x) < o.w / 2 + 0.22 && Math.abs(y - o.y) < o.d / 2 + 0.22) { open[c] = o.room.free(x, y) ? 1 : 0; reach[c] = 0; cells.push(c); } });
    const wave = cells.filter((c) => open[c] && SIDES.some((d) => reach[c + d] && Math.abs(level[c + d] - level[c]) < STEP_UP));
    for (const c of wave) reach[c] = 1;
    for (const c of wave) for (const d of SIDES) { const k = c + d; if (open[k] && !reach[k] && Math.abs(level[k] - level[c]) < STEP_UP) { reach[k] = 1; wave.push(k); } }
  }
  const middle = (x, y) => center(cellOf(x, y));
  return { free, middle, roomAt, pass, height, nearest, find, pick, hidden, bits, refit, clear, haul, park };
}
