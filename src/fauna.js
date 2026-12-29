// Wo wilde Tiere leben: sucht ihnen Reviere und Wege, auf denen nichts im Weg steht. Aussehen und Bewegung stehen in objects/wild.js.
import { molehills, wild } from './objects/wild.js';
import { WATER_DEPTH } from './terrain.js';
import { cos, hypot, sin } from './exact.js';

const AIR = ['grass', 'fireflies', 'gulls', 'villager', 'pet', 'clockwork', 'boat', 'ducks', 'lilies', 'bridge', 'tree'];
const day = (from, to) => (h) => h > from && h < to;
const night = (h, season) => (h > 20.5 || h < 5) && season.snow < 0.3; // im Winter schlafen Igel
const thawed = (h, season) => season.snow < 0.3; // und Frösche auch
/** Rotte: ein Keiler, vier Bachen, sieben Frischlinge. Die Frischlinge laufen zwischen den Bachen. */
const SOUNDER = ['sow', 'piglet', 'piglet', 'sow', 'piglet', 'piglet', 'sow', 'piglet', 'piglet', 'sow', 'piglet', 'boar'];
const FLOCKS = [['sparrow', 6], ['sparrow', 5], ['blackbird', 2], ['tit', 4], ['robin', 1], ['tit', 3], ['blackbird', 1]];

const SLOPE = 0.6124; // so viel wandert der Blick je Achse, während er um 0.5 steigt (siehe camera.js)
/** Aus wie vielen der vier Blickrichtungen verdeckt eine Baumkrone die Stelle? Gerechnet wie hidden() in walk.js. */
export function veiled(trees, [x, y]) {
  let n = 0;
  for (const fx of [-SLOPE, SLOPE]) for (const fy of [-SLOPE, SLOPE]) if (trees.some((o) => {
    const s = o.r / 2.4, d = [o.x - x, o.y - y, 3.5 * s - 0.3], along = d[0] * fx + d[1] * fy + d[2] * 0.5;
    return along > 0 && hypot(d[0] - fx * along, d[1] - fy * along, d[2] - 0.5 * along) < 1.45 * s;
  })) n++;
  return n;
}

/** Verteilt die Tiere. r: eigener Würfel, half: Rand der Welt. Kommt zuletzt, damit sich an der Insel nichts verschiebt. */
export function fauna(r, land, objects, half) {
  const out = [], trees = objects.filter((o) => o.kind === 'tree'), houses = objects.filter((o) => o.kind === 'house'), solids = objects.filter((o) => !AIR.includes(o.kind));
  const gap = (o, x, y) => (o.w && o.d ? hypot(Math.max(0, Math.abs(o.x - x) - o.w / 2), Math.max(0, Math.abs(o.y - y) - o.d / 2)) : hypot(o.x - x, o.y - y) - o.r);
  const remote = (x, y, least) => houses.every((o) => hypot(o.x - x, o.y - y) > least);
  const woods = (x, y, reach = 7) => { let n = 0; for (const t of trees) if (Math.abs(t.x - x) < reach && Math.abs(t.y - y) < reach) n++; return n; };
  const open = (x, y, most) => veiled(trees.filter((t) => Math.abs(t.x - x) < 12 && Math.abs(t.y - y) < 12), [x, y]) <= most; // aus höchstens so vielen Richtungen verdeckt
  const dry = (x, y) => land.inland(x, y) > 1.2 && land.water(x, y) > 0.5 && Math.abs(land.height(x, y)) < 0.02;
  const seed = () => r.int(1, 1e6);
  const anywhere = () => [r.span(-half + 8, half - 8), r.span(-half + 8, half - 8)];

  /** Prüft Stellen und gerade Wege rund um eine Mitte. */
  function around([x, y], reach) {
    const near = solids.filter((o) => hypot(o.x - x, o.y - y) < reach + o.r + 3), wood = trees.filter((o) => hypot(o.x - x, o.y - y) < reach + 3);
    const free = (p, room = 0.3) => dry(...p) && near.every((o) => gap(o, ...p) > room) && wood.every((t) => hypot(t.x - p[0], t.y - p[1]) > 0.24 + room * 0.4);
    const clear = (a, b, test = free) => { const n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 0.3); for (let i = 0; i <= n; i++) if (!test([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n])) return false; return true; };
    return { free, clear, wood };
  }
  /** Rundweg aus freien Halten: next() schlägt eine Stelle vor, links prüft den Weg dorthin. null: hier geht es nicht. */
  function wander(start, count, next, links) {
    const list = [start];
    for (let tries = 0; list.length < count && tries < count * 25; tries++) { const q = next(list.at(-1)); if (q && links(list.at(-1), q)) list.push(q); }
    return list.length >= Math.min(4, count) ? list : null;
  }
  const beside = ([x, y], a, b) => { const w = r.span(0, 6.283), d = r.span(a, b); return [x + cos(w) * d, y + sin(w) * d]; };
  /** Gibt jedem Tier einer Gruppe an jedem Halt seinen Platz, zu dem es vom vorigen gerade laufen kann. */
  function gather(list, count, spread, { free, clear }) {
    const stops = [];
    for (const p of list) {
      const spots = [];
      for (let i = 0; i < count; i++) {
        let best = null;
        for (let tries = 0; !best && tries < 40; tries++) { const q = beside(p, 0, spread * (0.6 + tries / 50)); if (free(q) && spots.every((o) => hypot(o[0] - q[0], o[1] - q[1]) > (tries < 25 ? 0.6 : 0.3)) && (!stops.length || clear(stops.at(-1)[i], q))) best = q; }
        if (!best) return stops.length >= 4 ? stops : null;
        spots.push(best);
      }
      stops.push(spots);
    }
    return stops;
  }
  /** Sucht so lange nach Revieren, bis count Tiere oder Gruppen untergebracht sind. apart: Abstand untereinander. */
  function settle(count, tries, apart, home, make) {
    const homes = [];
    for (let i = 0; i < tries && homes.length < count; i++) {
      const p = anywhere();
      if (!home(...p) || homes.some((q) => hypot(q[0] - p[0], q[1] - p[1]) < apart)) continue;
      const o = make(p, homes.length);
      if (o) { homes.push(p); out.push(o); }
    }
  }
  /** Rudel, Rotte oder Sprung Rehe: reach ist das Revier, in dem next() Halte sucht. */
  function band(p, members, { reach, hops, count, spread, fits, ...rest }) {
    const here = around(p, reach + 3);
    if (!here.free(p)) return null;
    const list = wander(p, count, (q) => { const n = beside(q, ...hops); return hypot(n[0] - p[0], n[1] - p[1]) < reach && here.free(n) && fits(...n) ? n : null; }, (a, b) => here.clear(a, b));
    const stops = list && gather(list, members.length, spread, here);
    return stops && wild({ members, stops, seed: seed(), ...rest });
  }

  // Wölfe: drei, im dichten Wald. Sie lagern, wo aus möglichst allen Blickrichtungen Kronen vor ihnen stehen, und wechseln selten den Platz.
  const deep = Array.from({ length: 700 }, anywhere).filter((p) => dry(...p) && remote(...p, 22)).map((p) => ({ p, n: woods(...p, 9) })).sort((a, b) => b.n - a.n).slice(0, 30);
  /** Rudel um p; least: aus so vielen der vier Richtungen muss ein Platz verdeckt sein. */
  function lair(p, least) {
    const here = around(p, 16), spots = [];
    for (let i = 0; i < 700; i++) { const s = beside(p, 0, 13), v = veiled(here.wood, s); if (v >= least && here.free(s, 0.2)) spots.push({ s, v }); }
    spots.sort((a, b) => b.v - a.v);
    const stops = [], far = (a, b) => hypot(a[0] - b[0], a[1] - b[1]);
    for (let round = 0; round < 3 && stops.length < 7; round++) for (const { s } of spots) {
      if (stops.length > 6) break;
      const last = stops.at(-1);
      if (last && (far(s, last[0]) < 3.5 || stops.slice(-3).some((q) => far(q[0], s) < 1.5) || !here.clear(last[0], s))) continue;
      const den = [s];
      for (const { s: q } of spots) if (den.length < 3 && far(q, s) < 3.5 && den.every((o) => far(o, q) > 0.8) && (!last || here.clear(last[den.length], q))) den.push(q);
      if (den.length === 3) stops.push(den);
    }
    return stops.length > 3 ? wild({ members: ['wolf', 'wolf', 'wolf'], stops, speed: 2.2, rest: [70, 140], lag: 1, seed: seed() }) : null;
  }
  for (const least of [4, 3, 2, 1]) { for (const { p } of deep) { const o = lair(p, least); if (o) { out.push(o); break; } } if (out.length) break; }
  const [pack] = out, wary = (x, y) => !pack || hypot(pack.x - x, pack.y - y) > 26; // die anderen halten Abstand
  // Wildschweine: eine oder zwei Rotten im Wald. Rehe: selten, an Waldrändern
  settle(r.int(1, 2), 900, 45, (x, y) => dry(x, y) && wary(x, y) && remote(x, y, 15) && woods(x, y) > 6, (p) => band(p, SOUNDER, { reach: 15, hops: [3.5, 8], count: 9, spread: 1.7, fits: (x, y) => woods(x, y) > 3 && remote(x, y, 12) && open(x, y, 2), speed: 0.9, rest: [14, 34], lag: 0.45 }));
  settle(2, 900, 60, (x, y) => dry(x, y) && wary(x, y) && remote(x, y, 15) && woods(x, y) > 2 && woods(x, y) < 8, (p, i) => band(p, i ? ['doe', 'fawn'] : ['doe', 'buck', 'doe'], { reach: 18, hops: [5, 12], count: 8, spread: 1.8, fits: (x, y) => woods(x, y) > 0 && remote(x, y, 12) && open(x, y, 0), speed: 1.3, rest: [16, 40], lag: 1.1 }));
  // Eichhörnchen laufen von Stamm zu Stamm
  settle(22, 700, 12, (x, y) => dry(x, y) && woods(x, y) > 3, (p) => {
    const here = around(p, 10), foot = (t) => beside([t.x, t.y], 0.3, 0.36), test = (q) => dry(...q) && here.free(q, 0);
    const list = here.wood.length > 2 && wander(foot(r.pick(here.wood)), 9, (q) => { const t = r.pick(here.wood), d = hypot(t.x - q[0], t.y - q[1]); return d > 1 && d < 7 ? foot(t) : null; }, (a, b) => here.clear(a, b, test));
    return list && wild({ members: ['squirrel'], stops: list.map((q) => [q]), speed: 2.4, rest: [5, 15], awake: day(5.5, 19.5), seed: seed() });
  });
  // Vögel: kleine Schwärme auf Wiesen, Wegen und Plätzen, zwei davon in den Dörfern
  const perch = (p, i) => {
    const [type, count] = FLOCKS[i % FLOCKS.length], here = around(p, 16);
    const list = here.free(p) && wander(p, 8, (q) => { const n = beside(q, 4, 13); return hypot(n[0] - p[0], n[1] - p[1]) < 14 && here.free(n, 0.7) ? n : null; }, () => true), any = { free: here.free, clear: () => true };
    const stops = list && gather(list, count, 1.3, any);
    return stops && wild({ members: Array(count).fill(type), stops, speed: 4.5, rest: [9, 26], lag: 0.22, awake: day(5, 20), seed: seed() });
  };
  for (const t of land.towns) for (let i = 0; i < 30; i++) { const o = perch(beside([t.x, t.y], 3, 9), out.length % 2); if (o) { out.push(o); break; } }
  settle(14, 500, 18, (x, y) => dry(x, y) && woods(x, y, 5) < 5 && open(x, y, 1), perch);
  // Igel: nachts zwischen Häusern und Hecken
  settle(9, 900, 14, (x, y) => dry(x, y) && !remote(x, y, 16) && woods(x, y) > 0, (p) => band(p, ['hedgehog'], { reach: 8, hops: [1.5, 5], count: 9, spread: 0.2, fits: (x, y) => open(x, y, 2), speed: 0.4, rest: [3, 9], awake: night }));
  // Frösche: am Ufer von See und Fluss, manchmal im Wasser
  const wet = (x, y) => land.water(x, y), bank = (x, y) => land.inland(x, y) > 1 && wet(x, y) < 0.7 && wet(x, y) > -0.9 && land.path(x, y) > 0.8 && land.bridges.every((b) => hypot((b.a[0] + b.b[0]) / 2 - x, (b.a[1] + b.b[1]) / 2 - y) > 4);
  settle(16, 6000, 6, (x, y) => bank(x, y) && wet(x, y) > 0.15 && open(x, y, 1), (p) => {
    const near = solids.filter((o) => hypot(o.x - p[0], o.y - p[1]) < 6 + o.r), ok = (q) => bank(...q) && near.every((o) => gap(o, ...q) > 0.15) && trees.every((t) => hypot(t.x - q[0], t.y - q[1]) > 0.4), { clear } = around(p, 1);
    const list = wander(p, 9, (q) => { const n = beside(q, 0.4, 1.8); return hypot(n[0] - p[0], n[1] - p[1]) < 3 && open(...n, 1) ? n : null; }, (a, b) => clear(a, b, ok));
    return list && wild({ members: ['frog'], stops: list.map((q) => [q]), speed: 1.5, rest: [4, 16], awake: thawed, level: (x, y) => (land.water(x, y) < 0 ? -WATER_DEPTH : 0), seed: seed() });
  });
  // Maulwürfe: Hügel auf offenen Wiesen
  settle(8, 700, 22, (x, y) => dry(x, y) && remote(x, y, 7) && open(x, y, 0) && land.path(x, y) > 1.5, (p) => {
    const here = around(p, 4), hills = [];
    for (let i = 0; i < 40 && hills.length < 5; i++) { const q = beside(hills.at(-1) ?? p, 0.7, 1.4); if (here.free(q, 0.6) && open(...q, 0) && land.path(...q) > 0.7 && land.water(...q) > 1 && hills.every((h) => hypot(h[0] - q[0], h[1] - q[1]) > 0.65)) hills.push([...q, r.span(0.22, 0.34)]); }
    return hills.length > 2 ? molehills({ hills, seed: seed() }) : null;
  });
  return out;
}
