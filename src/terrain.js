// Gelände: Küste, Fluss, See und Wege als Abstandsfelder über der ganzen Welt.
// Negativ heißt "mittendrin", positiv ist der Abstand zum Rand in Kacheln.
import { noise, rng, smoothstep } from './noise.js';
import { atan2, cbrt, cos, exp, hypot, sin } from './exact.js';

export const FIELD_RES = 4;
const RES = FIELD_RES; // Stützstellen pro Kachel
const MARGIN = 8; // das Feld reicht über den Weltrand hinaus aufs Meer
const LEAST = 9;
export const WATER_DEPTH = 0.3; // so tief liegt der Wasserspiegel unter der Wiese
export const SEA = 3.4; // so tief liegt das Meer unter der Wiese
export const BEACH = 8, CLIFF = 1.2; // Breite der Küste von der Wasserlinie bis zur Wiese, in Kacheln

/**
 * Höhe der Küste: 0 auf der Wiese, -SEA am Meer. d ist der Abstand zur Wasserlinie,
 * steep 0 (Strand) bis 1 (Klippe). Der Shader GROUND rechnet genauso.
 */
export const coastWidth = (steep) => BEACH + (CLIFF - BEACH) * steep;
export function coastHeight(d, steep) {
  const t = Math.max(0, Math.min(1, d / coastWidth(steep)));
  const sand = t * t * (3 - 2 * t);
  const ledge = t < 0.35 ? t * 1.3 : t < 0.65 ? 0.455 + (t - 0.35) * 0.3 : 0.545 + (t - 0.65) * 1.3; // Absatz auf halber Höhe
  return -SEA * (1 - sand - (ledge - sand) * steep);
}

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
        return hypot(x - ax - dx * t, y - ay - dy * t) - wa - (wb - wa) * t + wobble(x, y) * rough;
      });
    }
  }
}
const wobble = (x, y) => noise(x * 1.6 + 5, y * 1.6 + 19) - 0.5;

/** Tabelle über den Kreis für eine teure Funktion des Winkels. */
const TURN = 4096, STEP = TURN / (2 * Math.PI);
function angular(fn) {
  const list = Float64Array.from({ length: TURN + 2 }, (_, i) => fn((i - TURN / 2) / STEP));
  return (a) => { const q = a * STEP + TURN / 2, i = Math.floor(q); return list[i] + (list[i + 1] - list[i]) * (q - i); };
}
const NAMES = ['Uferau', 'Lindenhag', 'Moosbach', 'Apfelhain', 'Birkenrode', 'Wiesental', 'Kieselfurt', 'Haselgrund', 'Mohnfeld', 'Erlenbruck', 'Sonnenried', 'Kranichau'];

export function terrain(seed, half) {
  const r = rng(seed * 31 + 5), span = (a, b) => a + r() * (b - a);
  const water = new Field(half), path = new Field(half), coast = new Field(half), steep = new Field(half);
  const shore = half - 20; // mittlerer Abstand der Küste von der Inselmitte

  // --- Fluss: schlängelt sich durch die Mitte und trennt die beiden Hälften der Insel ---
  const flip = r() < 0.5, side = r() < 0.5 ? -1 : 1, down = r() < 0.5 ? -1 : 1;
  const turn = (t, c) => (flip ? [c, t] : [t, c]); // Längs- und Querachse
  const [p1, p2, f1, f2] = [span(0, 6.28), span(0, 6.28), span(0.045, 0.065), span(0.11, 0.16)];
  const bend = (t) => 7 * sin(t * f1 + p1) + 2.5 * sin(t * f2 + p2);
  const lt = span(-32, 32), size = span(7, 9), lake = turn(lt, bend(lt) + side * 4);
  // Auf jeder Seite ein Dorf. Das erste bekommt den Hafen und deshalb einen Strand
  const towns = [side, -side].map((s) => { const [x, y] = turn(span(-18, 18), s * 42); return { x, y, name: '' }; });
  const first = Math.floor(r() * NAMES.length);
  towns.forEach((t, i) => { t.name = NAMES[(first + i * 5) % NAMES.length]; });

  // --- Küste: um die Mitte gelegte Linie, mal Strand, mal Klippe ---
  const [c1, c2, c3, c4, c5, s1, s2, s3] = Array.from({ length: 8 }, () => span(0, 6.28));
  const angleTo = ([x, y]) => atan2(y, x), rho = (x, y) => cbrt(Math.abs(x * x * x) + Math.abs(y * y * y));
  const around = (a, b, w) => { const q = atan2(sin(a - b), cos(a - b)) / w; return exp(-(q * q * q * q)); };
  const mouth = angleTo(turn(down * shore, bend(down * shore))), apart = (a, b) => atan2(sin(a - b), cos(a - b));
  // Vor beiden Dörfern ein Strand für den Steg, mit Abstand zum Wasserfall an der Mündung
  const landings = towns.map((t) => { const a = angleTo([t.x, t.y]), d = apart(a, mouth); return Math.abs(d) < 0.5 ? mouth + (d < 0 ? -0.5 : 0.5) : a; });
  // Beides hängt nur vom Winkel ab und kommt deshalb aus einer Tabelle
  const bays = angular((a) => shore + 5 * sin(a * 2 + c1) + 4.5 * sin(a * 3 + c2) + 4 * sin(a * 5 + c3) + 2.8 * sin(a * 8 + c4) + 2 * sin(a * 13 + c5));
  const rocks = angular((a) => {
    const rocky = smoothstep(-0.2, 0.25, 0.6 * sin(a * 3 + s1) + 0.5 * sin(a * 5 + s2) + 0.35 * sin(a * 8 + s3));
    return Math.max(rocky * (1 - around(a, landings[0], 0.27)) * (1 - around(a, landings[1], 0.27)), around(a, mouth, 0.16)); // an der Mündung immer ein Wasserfall
  });
  for (let j = 0, i = 0; j < coast.n; j++) for (let k = 0; k < coast.n; k++, i++) {
    const x = k / RES - coast.off, y = j / RES - coast.off, a = atan2(y, x), cliff = steep.v[i] = rocks(a);
    coast.v[i] = bays(a) - rho(x, y) + (noise(x * 0.35 + 3, y * 0.35 + 9) - 0.5) * 3 + (noise(x * 1.1 + 7, y * 1.1) - 0.5) * cliff;
  }
  // Vorgelagerte Felsinseln mit Graskappe
  const isles = [];
  for (let i = 0; i < 1500 && isles.length < 12; i++) {
    const a = span(0, 6.28), q = span(shore - 6, half - 2), x = cos(a) * q, y = sin(a) * q, size = span(1.5, 3), d = coast.at(x, y);
    if (d > -size - 1.6 || d < -size - 5 || isles.some((o) => hypot(o.x - x, o.y - y) < o.size + size + 3) || Math.abs(apart(a, mouth)) < 0.1 || landings.some((b) => Math.abs(apart(a, b)) < 0.3)) continue;
    isles.push({ x, y, size });
  }
  for (const { x: ix, y: iy, size: s } of isles) {
    const reach = 11, cell = (v) => Math.max(0, Math.min(coast.n - 1, Math.round((v + coast.off) * RES)));
    for (let j = cell(iy - reach); j <= cell(iy + reach); j++) for (let k = cell(ix - reach); k <= cell(ix + reach); k++) {
      const x = k / RES - coast.off, y = j / RES - coast.off, d = s - hypot(x - ix, y - iy) + (noise(x * 0.8 + 11, y * 0.8) - 0.5) * 1.6, i = j * coast.n + k;
      if (d > coast.v[i]) { coast.v[i] = d; steep.v[i] = Math.max(steep.v[i], smoothstep(-2.5, -0.5, d)); }
    }
  }

  /** Abstand zur Kante der Wiese: positiv auf ebenem Land, negativ auf Strand, Klippe und Meer. */
  const inland = (x, y) => coast.at(x, y) - coastWidth(steep.at(x, y));

  const river = [];
  let source = lt;
  while (Math.abs(source) < shore - 12 && inland(...turn(source - down, bend(source - down))) > 5) source -= down;
  for (let t = source; Math.abs(t) <= half + 6; t += down * 0.75) river.push(turn(t, bend(t)));
  water.line(river, (i) => (1.35 + 0.35 * sin(i * 0.21 + p2)) * Math.min(1, 0.3 + i * 0.07), 0.9);

  // --- See: eine Ausbuchtung des Flusses ---
  const shape = [span(0, 6.28), span(0, 6.28)];
  water.stamp(lake[0] - 15, lake[1] - 15, lake[0] + 15, lake[1] + 15, (x, y) => {
    const dx = x - lake[0], dy = y - lake[1], a = atan2(dy, dx);
    return hypot(dx, dy) - size * (1 + 0.13 * sin(a * 2 + shape[0]) + 0.08 * sin(a * 3 + shape[1])) + wobble(x, y) * 1.3;
  });

  // --- Wege: jede Haustür sucht den günstigsten Weg zum schon vorhandenen Netz ---
  const n = half * 2, cost = new Float32Array(n * n), net = new Map(); // Zelle -> Punkt des Weges
  const cellOf = (x, y) => Math.max(1, Math.min(n - 2, Math.floor(y + half))) * n + Math.max(1, Math.min(n - 2, Math.floor(x + half)));
  const center = (c) => [(c % n) + 0.5 - half, Math.floor(c / n) + 0.5 - half];
  const bridges = [], roads = new Map(); // roads: Wegpunkt -> Nachbarpunkte
  const key = (p) => `${p[0]},${p[1]}`;
  const join = (a, b) => { const k = key(a); if (!roads.has(k)) roads.set(k, []); roads.get(k).push(b); };

  /** Verbindet die Dörfer und alle Häuser; blocks sind Flächen, um die der Weg herumführt. */
  function connect(houses, blocks) {
    walls = blocks;
    for (let c = 0; c < n * n; c++) {
      const [x, y] = center(c), w = water.at(x, y);
      cost[c] = 1 + noise(x * 2.1 + 3, y * 2.1 + 8) * 1.4 + (w < -2.4 ? 80 : w < 0 ? 14 : w < 1 ? 4 : 0) + (inland(x, y) >= 2 ? 0 : steep.at(x, y) < 0.15 && coast.at(x, y) > 1.6 ? 5 : inland(x, y) < 0.7 ? 300 : 20);
    }
    for (const h of blocks) for (let c = 0; c < n * n; c++) {
      const [x, y] = center(c);
      const gap = Math.max(Math.abs(x - h.x) - h.w / 2, Math.abs(y - h.y) - h.d / 2);
      if (gap < 0.7) cost[c] += gap < 0.2 ? 500 : 25; // hindurch nie, dicht vorbei nur zur Not
    }
    // Marktplätze: je ein Rundweg um den Brunnen, an den alle Wege anschließen
    const plazas = towns.map((plaza) => {
      path.stamp(plaza.x - 6, plaza.y - 6, plaza.x + 6, plaza.y + 6, (x, y) => hypot(x - plaza.x, y - plaza.y) - plaza.r + 0.1);
      const ring = plaza.ring = Array.from({ length: 12 }, (_, i) => [plaza.x + cos(i * Math.PI / 6) * 1.9, plaza.y + sin(i * Math.PI / 6) * 1.9]);
      ring.forEach((p, i) => { const q = ring[(i + 1) % 12]; join(p, q); join(q, p); });
      return () => { for (const p of ring) if (!net.has(cellOf(...p))) net.set(cellOf(...p), p); };
    });
    // Zuerst die Landstraße vom zweiten Dorf zum ersten, dann die Häuser von innen nach außen
    plazas[0]();
    const [a, b] = towns, far = hypot(a.x - b.x, a.y - b.y), toward = [(a.x - b.x) / far, (a.y - b.y) / far];
    const exit = b.ring.filter((_, i) => i === 0 || (i > 5 && i < 10)).reduce((p, q) => ((q[0] - b.x) * toward[0] + (q[1] - b.y) * toward[1] > (p[0] - b.x) * toward[0] + (p[1] - b.y) * toward[1] ? q : p)); // zwischen den Marktständen hindurch
    walk({ door: exit, out: [(exit[0] - b.x) / 1.9, (exit[1] - b.y) / 1.9] });
    plazas[1]();
    const nearest = (o) => Math.min(...towns.map((t) => hypot(o.x - t.x, o.y - t.y)));
    const quay = (o) => (o.w < 0 ? 0 : 1); // zuerst die Stege, damit sich die Fischerhütten an deren Weg anschließen
    const order = [...houses].sort((p, q) => quay(p) - quay(q) || nearest(p) - nearest(q));
    for (const h of order) walk(h);
    crossing();
  }
  /** Schließt nachträglich etwas an, ohne die übrigen Wege zu ändern; der Weg führt um block herum. */
  function attach(house, block) {
    walls = [...walls, block];
    for (let c = 0; c < n * n; c++) {
      const [x, y] = center(c);
      if (Math.max(Math.abs(x - block.x) - block.w / 2, Math.abs(y - block.y) - block.d / 2) < 0.3) cost[c] += 500;
    }
    walk(house);
  }
  /** Zweite Brücke ein gutes Stück entfernt von der ersten, damit man nicht immer denselben Weg geht. */
  function crossing() {
    const across = turn(0, 1), at = (p, s) => [p[0] + across[0] * s, p[1] + across[1] * s];
    const apart = (p) => Math.min(...bridges.map((b) => hypot((b.a[0] + b.b[0]) / 2 - p[0], (b.a[1] + b.b[1]) / 2 - p[1])));
    const spot = river.slice(6).filter((p) => apart(p) > 32 && [-9, -6, -4, 4, 6, 9].every((s) => water.at(...at(p, s)) > 0.8 && inland(...at(p, s)) > 2)
      && !walls.some((h) => Math.abs(h.x - p[0]) < h.w / 2 + 6 && Math.abs(h.y - p[1]) < h.d / 2 + 6)).sort((p, q) => Math.abs(apart(p) - 50) - Math.abs(apart(q) - 50))[0];
    if (!spot) return;
    for (const s of [-1, 1]) walk({ door: at(spot, s * 4), out: [across[0] * s, across[1] * s] });
    lay([at(spot, -4), spot, at(spot, 4)]);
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

  function walk({ door: [dx, dy], out: [ox, oy] }) {
    const ahead = [dx + ox * 1.1, dy + oy * 1.1], startCell = cellOf(...ahead);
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
      if (from > 0 && deepest < -0.05) bridges.push({ a: fine[from - 1], b: p });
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

  /** Alle Felder verschränkt für die Grafikkarte: Wasser, Weg, Küste, Steilheit. Erst nach connect() abrufen. */
  let packed;
  function pack() {
    if (packed) return packed;
    const data = new Float32Array(water.v.length * 4);
    [water, path, coast, steep].forEach(({ v }, k) => { for (let i = 0; i < v.length; i++) data[i * 4 + k] = v[i]; });
    return packed = { n: water.n, off: water.off, data };
  }

  return {
    get grid() { return pack(); },
    water: (x, y) => water.at(x, y),
    path: (x, y) => path.at(x, y),
    coast: (x, y) => coast.at(x, y), // Abstand zum Meer
    steep: (x, y) => steep.at(x, y),
    height: (x, y) => coastHeight(coast.at(x, y), steep.at(x, y)),
    inland,
    towns, // Mitten der beiden Dörfer mit Namen, Platzradius r und ring, dem Rundweg auf dem Marktplatz
    half, flow: turn(down, 0), river, lake: { x: lake[0], y: lake[1], size }, bridges, connect, attach, route, isles,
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
