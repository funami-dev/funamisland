// Gelände: Fluss, See und Wege als Abstandsfelder über der ganzen Welt.
// Negativ heißt "mittendrin", positiv ist der Abstand zum Rand in Kacheln.
import { noise, rng } from './noise.js';

export const FIELD_RES = 4;
const RES = FIELD_RES; // Stützstellen pro Kachel
const MARGIN = 4; // das Feld reicht über den Weltrand hinaus, dort läuft der Fluss weiter
const LEAST = 9;
export const WATER_DEPTH = 0.3; // so tief liegt der Wasserspiegel unter der Wiese

class Field {
  constructor(half) {
    this.off = half + MARGIN;
    this.n = this.off * 2 * RES + 1;
    this.v = new Float32Array(this.n * this.n).fill(LEAST);
  }
  /** Weich interpolierter Wert an einer Weltposition. */
  at(x, y) {
    const { n, v, off } = this;
    const gx = Math.max(0, Math.min(n - 1.001, (x + off) * RES)), gy = Math.max(0, Math.min(n - 1.001, (y + off) * RES));
    const ix = gx | 0, iy = gy | 0, fx = gx - ix, fy = gy - iy, i = iy * n + ix;
    const a = v[i] + (v[i + 1] - v[i]) * fx, b = v[i + n] + (v[i + n + 1] - v[i + n]) * fx;
    return a + (b - a) * fy;
  }
  /** Trägt fn(x, y) im Umkreis ein, der kleinere Abstand gewinnt. */
  stamp(x0, y0, x1, y1, fn) {
    const { n, v, off } = this, cell = (k) => Math.max(0, Math.min(n - 1, Math.round((k + off) * RES)));
    for (let j = cell(y0); j <= cell(y1); j++) for (let i = cell(x0); i <= cell(x1); i++) {
      const d = fn(i / RES - off, j / RES - off);
      if (d < v[j * n + i]) v[j * n + i] = d;
    }
  }
  /** Linienzug mit halber Breite width(i) an Punkt i; das Rauschen macht die Ränder unregelmäßig. */
  line(points, width, rough) {
    const reach = 4;
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1], [bx, by] = points[i], dx = bx - ax, dy = by - ay, q = dx * dx + dy * dy || 1;
      const wa = width(i - 1), wb = width(i);
      this.stamp(Math.min(ax, bx) - reach, Math.min(ay, by) - reach, Math.max(ax, bx) + reach, Math.max(ay, by) + reach, (x, y) => {
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / q));
        return Math.hypot(x - ax - dx * t, y - ay - dy * t) - wa - (wb - wa) * t + wobble(x, y) * rough;
      });
    }
  }
}
const wobble = (x, y) => noise(x * 1.6 + 5, y * 1.6 + 19) - 0.5;

export function terrain(seed, half) {
  const r = rng(seed * 31 + 5), span = (a, b) => a + r() * (b - a);
  const water = new Field(half), path = new Field(half);

  // --- Fluss: quer durch die Welt, immer mit Abstand zum Startfeld in der Mitte ---
  const flip = r() < 0.5, side = r() < 0.5 ? -1 : 1, down = r() < 0.5 ? -1 : 1;
  const turn = (t, c) => (flip ? [c, t] : [t, c]); // Längs- und Querachse
  const [p1, p2, f1, f2] = [span(0, 6.28), span(0, 6.28), span(0.055, 0.08), span(0.13, 0.19)];
  const bend = (t) => side * (25 + 6 * Math.sin(t * f1 + p1) + 3 * Math.sin(t * f2 + p2));
  const river = [];
  for (let t = -half - 3; t <= half + 3; t += 0.75) river.push(turn(t, bend(t)));
  water.line(river, (i) => 1.35 + 0.35 * Math.sin(i * 0.21 + p2), 0.9);

  // --- See: eine Ausbuchtung des Flusses ---
  const lt = span(-28, 28), size = span(6.5, 8.5), lake = turn(lt, bend(lt) + side * 4);
  const shape = [span(0, 6.28), span(0, 6.28)];
  water.stamp(lake[0] - 15, lake[1] - 15, lake[0] + 15, lake[1] + 15, (x, y) => {
    const dx = x - lake[0], dy = y - lake[1], a = Math.atan2(dy, dx);
    return Math.hypot(dx, dy) - size * (1 + 0.13 * Math.sin(a * 2 + shape[0]) + 0.08 * Math.sin(a * 3 + shape[1])) + wobble(x, y) * 1.3;
  });

  // --- Wege: jede Haustür sucht den günstigsten Weg zum schon vorhandenen Netz ---
  const n = half * 2, cost = new Float32Array(n * n), net = new Map(); // Zelle -> Punkt des Weges
  const cellOf = (x, y) => Math.max(1, Math.min(n - 2, Math.floor(y + half))) * n + Math.max(1, Math.min(n - 2, Math.floor(x + half)));
  const center = (c) => [(c % n) + 0.5 - half, Math.floor(c / n) + 0.5 - half];
  const bridges = [], roads = new Map(); // roads: Wegpunkt -> Nachbarpunkte
  const key = (p) => `${p[0]},${p[1]}`;
  const join = (a, b) => { const k = key(a); if (!roads.has(k)) roads.set(k, []); roads.get(k).push(b); };

  /** Verbindet alle Häuser; trees sind feste Bäume, um die der Weg herumführt. */
  function connect(houses, trees) {
    walls = houses;
    for (let c = 0; c < n * n; c++) {
      const [x, y] = center(c), w = water.at(x, y);
      cost[c] = 1 + noise(x * 2.1 + 3, y * 2.1 + 8) * 1.4 + (w < -2.4 ? 80 : w < 0 ? 14 : w < 1 ? 4 : 0);
    }
    for (const h of houses) for (let c = 0; c < n * n; c++) {
      const [x, y] = center(c);
      if (Math.abs(x - h.x) < h.w / 2 + 0.7 && Math.abs(y - h.y) < h.d / 2 + 0.7) cost[c] += 40;
    }
    for (const t of trees) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const c = cellOf(t.x + i, t.y + j), [x, y] = center(c);
      if (Math.hypot(x - t.x, y - t.y) < 1.7) cost[c] = Math.max(cost[c], 40);
    }
    const order = [...houses].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
    order.forEach((h, i) => { if (i || order.length > 1) walk(h, i === 0); });
  }

  let walls = [];
  /** Schiebt einen Punkt, der zu nah an einem Haus liegt, zur nächsten Hauskante hinaus. */
  function outside([x, y]) {
    for (const h of walls) {
      const dx = x - h.x, dy = y - h.y, ox = h.w / 2 + 0.7 - Math.abs(dx), oy = h.d / 2 + 0.7 - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      if (ox < oy) x += Math.sign(dx || 1) * ox; else y += Math.sign(dy || 1) * oy;
    }
    return [x, y];
  }

  function walk({ door: [dx, dy], out: [ox, oy] }, first) {
    const ahead = [dx + ox * 1.1, dy + oy * 1.1], startCell = cellOf(...ahead);
    if (first) { net.set(startCell, ahead); lay([[dx, dy], ahead]); return; }
    const cells = search(startCell);
    if (!cells) return;
    if (cells.length === 1) { lay([[dx, dy], ahead, net.get(startCell)]); return; } // Tür liegt schon am Weg
    let points = cells.map(center);
    points[0] = ahead;
    points[points.length - 1] = net.get(cells.at(-1));
    for (let pass = 0; pass < 4; pass++) { // Raster glätten, Anfang und Ende bleiben
      points = points.map((p, i) => (i === 0 || i === points.length - 1 ? p : [0, 1].map((k) => (points[i - 1][k] + 2 * p[k] + points[i + 1][k]) / 4)));
      points = points.map((p, i) => (i === 0 || i === points.length - 1 ? p : outside(p)));
    }
    cells.forEach((c, i) => { if (!net.has(c) && water.at(...points[i]) > 0.4) net.set(c, points[i]); cost[c] = Math.min(cost[c], 0.5); });
    lay([[dx, dy], ...points]);
  }

  function lay(points) {
    path.line(points, () => 0.46, 0.5);
    for (let i = 1; i < points.length; i++) { join(points[i - 1], points[i]); join(points[i], points[i - 1]); }
    // Kreuzt der Weg Wasser, entsteht eine Brücke von Ufer zu Ufer
    const fine = [];
    for (let i = 1; i < points.length; i++) for (let k = 0; k < 8; k++) fine.push([0, 1].map((a) => points[i - 1][a] + (points[i][a] - points[i - 1][a]) * k / 8));
    let from = -1, deepest = 0;
    fine.forEach((p, i) => {
      const w = water.at(...p);
      if (w < 0.25) { if (from < 0) { from = i; deepest = 0; } deepest = Math.min(deepest, w); return; }
      if (from > 0 && deepest < -0.4) bridges.push({ a: fine[from - 1], b: p });
      from = -1;
    });
  }

  /** Wegpunkte von einer Haustür zur anderen, null ohne Verbindung. */
  function route(from, to) {
    const prev = new Map([[key(from), null]]), queue = [from], goal = key(to);
    for (const p of queue) { // wächst während der Suche
      if (key(p) === goal) { const list = []; for (let q = p; q; q = prev.get(key(q))) list.unshift(q); return list; }
      for (const q of roads.get(key(p)) ?? []) if (!prev.has(key(q))) { prev.set(key(q), p); queue.push(q); }
    }
    return null;
  }

  /** Dijkstra vom Start bis zur ersten Zelle des Wegenetzes. */
  function search(start) {
    const dist = new Float32Array(n * n).fill(Infinity), prev = new Int32Array(n * n).fill(-1), heap = [[0, start]];
    dist[start] = 0;
    while (heap.length) {
      const [d, c] = pop(heap);
      if (d > dist[c]) continue;
      if (net.has(c)) { const list = []; for (let k = c; k >= 0; k = prev[k]) list.unshift(k); return list; }
      const cx = c % n, cy = Math.floor(c / n);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const x = cx + i, y = cy + j, k = y * n + x;
        if ((!i && !j) || x < 1 || y < 1 || x > n - 2 || y > n - 2) continue;
        const nd = Math.fround(d + (cost[c] + cost[k]) / 2 * (i && j ? 1.414 : 1));
        if (nd < dist[k]) { dist[k] = nd; prev[k] = c; push(heap, [nd, k]); }
      }
    }
    return null;
  }

  /** Beide Felder verschränkt für die Grafikkarte: Wasser, Weg, Wasser, Weg ... */
  function pack() {
    const data = new Float32Array(water.v.length * 2);
    for (let i = 0; i < water.v.length; i++) { data[i * 2] = water.v[i]; data[i * 2 + 1] = path.v[i]; }
    return { n: water.n, off: water.off, data };
  }

  return {
    get grid() { return pack(); },
    water: (x, y) => water.at(x, y),
    path: (x, y) => path.at(x, y),
    flow: turn(down, 0), river, lake: { x: lake[0], y: lake[1], size }, bridges, connect, route,
  };
}

function push(heap, item) {
  let i = heap.push(item) - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (heap[p][0] <= item[0]) break;
    heap[i] = heap[p]; i = p;
  }
  heap[i] = item;
}
function pop(heap) {
  const top = heap[0], item = heap.pop();
  if (!heap.length) return top;
  let i = 0;
  for (;;) {
    let k = i * 2 + 1;
    if (k >= heap.length) break;
    if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++;
    if (heap[k][0] >= item[0]) break;
    heap[i] = heap[k]; i = k;
  }
  heap[i] = item;
  return top;
}
