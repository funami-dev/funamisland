// Schmetterlinge, Käfer und Libellen: was wann wo unterwegs ist. Ohne Bild, das malt objects/insects.js.
// Alles folgt aus Startwert und Uhr, damit Mitspieler dieselben sehen. Fangen kann sie jeder für sich.
import { hash, rng } from './noise.js';

/** at: 'flower' über der Wiese, 'tree' am Baumstamm, 'water' am Ufer. from, to: Uhrzeit. often: wie oft im Vergleich. flies: flattert umher. */
export const BUGS = {
  brimstone: { name: 'Zitronenfalter', at: 'flower', in: ['fruehling', 'sommer'], from: 7, to: 19, often: 5, flies: true },
  peacock: { name: 'Tagpfauenauge', one: 'Ein', it: 'es', at: 'flower', in: ['fruehling', 'sommer', 'herbst'], from: 8, to: 19, often: 4, flies: true },
  blue: { name: 'Bläuling', at: 'flower', in: ['sommer'], from: 9, to: 18, often: 4, flies: true },
  admiral: { name: 'Admiral', at: 'flower', in: ['sommer', 'herbst'], from: 9, to: 18, often: 3, flies: true },
  swallowtail: { name: 'Schwalbenschwanz', at: 'flower', in: ['sommer'], from: 10, to: 17, often: 1, flies: true },
  moth: { name: 'Mondvogel', at: 'tree', in: ['fruehling', 'sommer', 'herbst'], from: 20, to: 5, often: 4, flies: true },
  ladybird: { name: 'Marienkäfer', at: 'flower', in: ['fruehling', 'sommer', 'herbst'], from: 6, to: 20, often: 4 },
  rosechafer: { name: 'Rosenkäfer', at: 'flower', in: ['fruehling', 'sommer'], from: 9, to: 19, often: 2 },
  dungbeetle: { name: 'Mistkäfer', at: 'flower', in: ['sommer', 'herbst'], from: 17, to: 2, often: 4 },
  stagbeetle: { name: 'Hirschkäfer', at: 'tree', in: ['sommer'], from: 18, to: 3, often: 2 },
  dragonfly: { name: 'Libelle', one: 'Eine', it: 'sie', at: 'water', in: ['sommer', 'herbst'], from: 7, to: 20, often: 3, flies: true },
};
const KINDS = Object.keys(BUGS), PLENTY = { flower: 170, tree: 60, water: 45 }, APART = 5; // so viele Stellen je Art von Ort
export const STAY = 90; // Sekunden, dann ist jemand anderes da oder niemand
const SHARE = 0.62; // so oft ist eine Stelle besetzt

export const one = (k) => `${BUGS[k].one ?? 'Ein'} ${BUGS[k].name}`;
export const it = (k) => BUGS[k].it ?? 'ihn';
const abroad = ({ from, to }, hour) => (from < to ? hour >= from && hour < to : hour >= from || hour < to);

/** Stellen, an denen Insekten vorkommen: [{x, y, at, size}]. Gleiche Insel, gleiche Stellen. */
export function haunts(objects, land, map, half, seed) {
  const r = rng(seed * 1049 + 9), out = [], trees = objects.filter((o) => o.kind === 'tree'), walls = objects.filter((o) => o.kind === 'house');
  const open = (x, y) => land.inland(x, y) > 1 && map.free(x, y) && !walls.some((o) => Math.abs(o.x - x) < o.w / 2 + 1 && Math.abs(o.y - y) < o.d / 2 + 1);
  const fits = { flower: (x, y) => land.water(x, y) > 1.5 && land.path(x, y) > 0.7 && !trees.some((t) => Math.hypot(t.x - x, t.y - y) < t.r), water: (x, y) => land.water(x, y) > 0.3 && land.water(x, y) < 1 && !trees.some((t) => Math.hypot(t.x - x, t.y - y) < t.r * 0.8) };
  const put = (x, y, at, size = 1) => { if (out.some((o) => Math.hypot(o.x - x, o.y - y) < APART)) return false; out.push({ x, y, at, size }); return true; };
  for (const at of ['water', 'flower']) for (let i = 0, set = 0; i < 9000 && set < PLENTY[at]; i++) {
    const x = (r() * 2 - 1) * half, y = (r() * 2 - 1) * half;
    if (fits[at](x, y) && open(x, y) && put(x, y, at)) set++;
  }
  // Nur an Bäumen, die etwas für sich stehen, sonst verdeckt das Laub der Nachbarn den Stamm
  const single = trees.filter((t) => !trees.some((o) => o !== t && Math.hypot(o.x - t.x, o.y - t.y) < 4) && !walls.some((o) => Math.hypot(o.x - t.x, o.y - t.y) < 5));
  for (let i = 0, set = 0; i < 3000 && set < PLENTY.tree && single.length; i++) { const t = single[Math.floor(r() * single.length)]; if (Math.hypot(...[0, 1].map((j) => map.nearest(t.x, t.y)[j] - [t.x, t.y][j])) < 1.2 && put(t.x, t.y, 'tree', t.r / 2.4)) set++; }
  return out;
}
/** Der wievielte Wechsel ist an Stelle i? */
export const shift = (i, time) => Math.floor(time / STAY + hash(i, 61));
/** Wer ist gerade an Stelle i? Art oder null. */
export function visitor({ at }, i, seed, { time, hour, kind, rain }) {
  const n = shift(i, time), key = seed % 9973;
  if (rain > 0.3 || hash(i, n, key) > SHARE) return null;
  const list = KINDS.filter((k) => BUGS[k].at === at && BUGS[k].in.includes(kind) && abroad(BUGS[k], hour));
  let q = hash(n, i, key + 7) * list.reduce((a, k) => a + BUGS[k].often, 0);
  return list.find((k) => (q -= BUGS[k].often) < 0) ?? null;
}

const FLIGHT = 8, PAUSE = 4; // Sekunden flattern, dann sitzen
const soft = (v) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
/** Wo ist es, von seiner Stelle aus? [dx, dy, Höhe, sitzt es?, Richtung x, Richtung y] */
export function flutter(k, i, time) {
  if (!BUGS[k].flies) { const a = time * 0.07 + hash(i, 62) * 6.28; return BUGS[k].at === 'tree' ? [0, 0, 0.75 + Math.sin(a * 1.7) * 0.12, true, 1, 0] : [Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.1, true, -Math.sin(a), Math.cos(a)]; }
  const own = hash(i, 63) * 50, t = time + own, turn = Math.floor(t / (FLIGHT + PAUSE)), s = t - turn * (FLIGHT + PAUSE), sits = s > FLIGHT, u = (turn * FLIGHT + Math.min(s, FLIGHT)) * 0.9;
  const up = soft(s * 1.2) * soft((FLIGHT - s) * 1.2), low = k === 'moth' ? 0.7 : k === 'dragonfly' ? 0.35 : 0.24;
  const dx = Math.sin(u * 0.7 + own) * 0.9 + Math.sin(u * 1.9) * 0.25, dy = Math.cos(u * 0.53 + own) * 0.9 + Math.sin(u * 1.6 + 1) * 0.25;
  return [dx, dy, low + up * (0.5 + Math.sin(u * 3) * 0.16), sits, Math.cos(u * 0.7 + own), -Math.sin(u * 0.53 + own)];
}
