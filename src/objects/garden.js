// Beete neben den Häusern der Spieler: drei mal zwei im Holzrahmen. Was darin wächst, sagt garden.js.
import { RAMP } from '../palette.js';
import { hash } from '../noise.js';
import { box } from '../kit.js';
import { sprite } from '../sprite.js';
import { hypot } from '../exact.js';
import { PLOTS } from '../garden.js';

const CELL = 0.7, WIDE = CELL * 3 + 0.1, DEEP = CELL * 2 + 0.1;
const SEEDLING = ['.l.l.', '..l..'], SPROUT = ['l...l', '.lLl.', '..L..', '..L..'];
/** Bilder je Art: halb gewachsen und fertig. */
const ART = {
  tulip: [['..l..', 'l.L.l', '.lLl.', '..L..'], ['.r.r.', '.rrr.', '.rrr.', '..L..', 'l.L.l', '.lLl.', '..L..']],
  sunflower: [['..l..', '.lLl.', '..L..', 'l.L.l', '.lLl.', '..L..', '..L..'], ['.yyy.', 'yyyyy', 'yybyy', 'yyyyy', '.yyy.', '..L..', 'l.L.l', '.lLl.', '..L..', '..L..', '..L..']],
  lavender: [['l.l.l', 'l.l.l', '.LLL.', '..L..'], ['v.v.v', 'v.v.v', 'vvvvv', '.lvl.', '.LLL.', '..L..']],
  moonflower: [['..l..', 'l.L.l', '.lLl.', '..L..'], ['.m.m.', 'mmwmm', '.www.', 'mmwmm', '.mLm.', 'l.L.l', '.lLl.', '..L..']],
  carrot: [['l.l.l', '.lLl.', '..L..'], ['l.l.l.l', '.lLlLl.', '..LLL..', '..ooo..', '...o...']],
  cabbage: [['.lll.', 'lLLLl', '.LLL.'], ['..lll..', '.lglgl.', 'lgglggl', 'lLgggLl', '.LLLLL.']],
  pumpkin: [['l..l.', '.lLll', 'lL.L.'], ['...L...', '.ooooo.', 'oOoOoOo', 'oOoOoOo', '.OoOoO.']],
};
const COLORS = {
  l: [RAMP.leaf, 0.56], L: [RAMP.leaf, 0.36], g: [RAMP.meadow, 0.62], r: [RAMP.tile, 0.52], y: [RAMP.yellow, 0.46], b: [RAMP.bark, 0.16],
  v: [RAMP.paint, 0.46], m: [RAMP.glass, 0.8], w: [RAMP.white, 0.56], o: [RAMP.amber, 0.5], O: [RAMP.amber, 0.34],
};

/** house: das Haus, zu dem es gehört; turned: die lange Seite läuft nach Süden. */
export function garden({ x, y, turned, house }) {
  const w = turned ? DEEP : WIDE, d = turned ? WIDE : DEEP, soil = {};
  const cell = (i) => { const a = (i % 3 - 1) * CELL, b = (Math.floor(i / 3) - 0.5) * CELL; return turned ? [x + b, y + a] : [x + a, y + b]; };
  return {
    x, y, w, d, r: hypot(w, d) / 2, h: 0.5, kind: 'garden', house, cell,
    plots: Array(PLOTS).fill(null), // gesetzt von main.js
    build(b) {
      const f = { at: (p) => [p[0] + x, p[1] + y, p[2]], dir: (v) => v }, plank = (U, V, out) => { out.ramp = RAMP.bark; out.amb = U % 6 === 0 ? 0.2 : 0.34; };
      for (const s of [-1, 1]) {
        box(b, f, [-w / 2, s * (d / 2) - 0.04, 0], [w, 0.08, 0.13], plank, [RAMP.bark, 0.44]);
        box(b, f, [s * (w / 2) - 0.04, -d / 2, 0], [0.08, d, 0.13], plank, [RAMP.bark, 0.44]);
      }
      for (const [long, short, n] of [[w, d, turned ? 1 : 2], [d, w, turned ? 2 : 1]]) for (let i = 1; i <= n; i++) { // Bretter zwischen den Beeten
        const at = -long / 2 + 0.05 + i * CELL, across = long === w;
        box(b, f, across ? [at - 0.03, -short / 2, 0] : [-short / 2, at - 0.03, 0], across ? [0.06, short, 0.11] : [short, 0.06, 0.11], plank, [RAMP.bark, 0.4]);
      }
      const earth = (amb) => b.image((u, v, out) => { const X = Math.floor(u * 11), Y = Math.floor(v * 11); out.ramp = RAMP.soil; out.amb = amb + (Y % 4 === 0 ? -0.1 : 0) + hash(X, Y, 5) * 0.08; }, [11, 11]);
      soil.dry = earth(0.5); soil.wet = earth(0.26);
    },
    lampsLive() { return this.plots.flatMap((o, i) => (o?.k === 'moonflower' && o.stage === 3 ? [{ p: [...cell(i), 0.55], n: [0, 0, 1], r: 1.3 }] : [])); },
    live(g, { time, hour }) {
      for (let i = 0; i < PLOTS; i++) {
        const [cx, cy] = cell(i), o = this.plots[i], s = CELL / 2 - 0.015;
        g.quad([cx - s, cy - s, 0.08], [s * 2, 0, 0], [0, s * 2, 0], [0, 0, 1], o?.wet ? soil.wet : soil.dry);
        if (!o) continue;
        const rows = o.stage === 0 ? SEEDLING : o.stage === 1 ? SPROUT : ART[o.k][o.stage - 2], turn = hash(i, house.x, 3) < 0.5;
        for (const [a, b] of o.k === 'pumpkin' && o.stage > 1 || o.k === 'cabbage' && o.stage > 1 ? [[0, 0]] : [[-0.17, -0.17], [0.16, -0.14], [-0.15, 0.15], [0.17, 0.17]]) sprite(g, [cx + a, cy + b, 0.08], rows, COLORS, turn);
        if (o.k === 'moonflower' && o.stage === 3 && (hour > 19 || hour < 6)) for (const [a, b] of [[-0.17, -0.17], [0.16, -0.14], [-0.15, 0.15], [0.17, 0.17]]) g.ball(cx + a, cy + b, 0.36, 0.045, RAMP.glow, 0.85);
        if (o.fresh) for (let k = 0; k < 5; k++) { const t = (time * 1.8 + hash(k, i)) % 1; g.project(cx + (hash(k, 7) - 0.5) * 0.5, cy + (hash(k, 9) - 0.5) * 0.5, 0.75 - t * 0.65); for (const up of [0, 1]) g.put(Math.round(g.px), Math.round(g.py) - up, g.pc + 0.3, RAMP.glass, 0.6, 0.5); }
      }
    },
  };
}

const VIEWS = [[1, 1], [1, -1], [-1, -1], [-1, 1]]; // wohin die Kamera je Blickrichtung steht, die erste ist die am Anfang
const RISE = 0.577 * 1.4142; // so viel steigt der Blick je Kachel in x (und in y), das sind 30 Grad
/** Verdeckt o den Blick von (x, y) zur Kamera in Richtung (vx, vy)? Gerechnet wird, wo der Strahl über der Grundfläche ist und wie hoch er dort schon steht. */
function blocks(o, x, y, vx, vy) {
  const dx = (o.x - x) * vx, dy = (o.y - y) * vy; // vx und vy sind 1 oder -1
  if (o.kind === 'tree') { // Krone
    const mid = (dx + dy) / 2, off = (dx - dy) / 2, rest = o.r * o.r * 0.49 / 2 - off * off;
    if (rest <= 0) return false;
    const half = Math.sqrt(rest);
    return mid + half > 0.2 && 0.2 + (mid + half) * RISE > 1.2 && 0.2 + (mid - half) * RISE < o.h;
  }
  const w = o.w / 2 + 0.2, d = o.d / 2 + 0.2, near = Math.max(0.2, dx - w, dy - d);
  return near < Math.min(dx + w, dy + d) && 0.2 + near * RISE < o.h * 0.85 - 1.5;
}
/** Wie viel vom Platz steht hinter Häusern und Bäumen? Am meisten zählt die Blickrichtung am Anfang. */
export function covered(tall, x, y, w, d) {
  let sum = 0;
  VIEWS.forEach(([vx, vy], v) => {
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) if (tall.some((o) => blocks(o, x + a * w * 0.4, y + b * d * 0.4, vx, vy))) sum += v ? 0.1 : 1;
  });
  return sum;
}

/** Sucht zu jedem leeren Haus einen freien Platz in der Nähe der Tür, den man gut sieht. Eigene Suche ganz zum Schluss, damit sich an der Insel sonst nichts verschiebt. */
export function gardens(buildings, land, objects) {
  const out = [], solid = objects.filter((o) => !['grass', 'fireflies', 'gulls', 'villager', 'pet', 'clockwork', 'boat', 'ducks', 'lilies', 'bridge'].includes(o.kind));
  for (const house of buildings.filter((b) => b.type === 'home')) {
    const near = solid.filter((o) => hypot(o.x - house.x, o.y - house.y) < 13 + o.r), [ox, oy] = house.out, [px, py] = house.door, post = [px + oy * 1.05 + ox * 0.6, py - ox * 1.05 + oy * 0.6];
    const tall = solid.filter((o) => (o.kind === 'house' || o.kind === 'tree') && hypot(o.x - house.x, o.y - house.y) < 20);
    const spots = [];
    for (const turned of [false, true]) for (let i = -16; i <= 16; i++) for (let j = -16; j <= 16; j++) {
      const w = turned ? DEEP : WIDE, d = turned ? WIDE : DEEP, x = house.x + i * 0.45, y = house.y + j * 0.45;
      const gap = (o) => hypot(Math.max(0, Math.abs(o.x - x) - w / 2), Math.max(0, Math.abs(o.y - y) - d / 2));
      const box = (o) => Math.max(Math.abs(o.x - x) - (o.w + w) / 2, Math.abs(o.y - y) - (o.d + d) / 2);
      const far = hypot(x - px, y - py);
      if (box(house) < 0.35 || box(house) > 3 || gap({ x: post[0], y: post[1] }) < 0.3) continue;
      if (Math.abs((x - px) * oy - (y - py) * ox) < (ox ? d : w) / 2 + 0.55 && (x - px) * ox + (y - py) * oy > 0 && (x - px) * ox + (y - py) * oy < 2.6) continue; // der Weg zur Tür bleibt frei
      if (near.some((o) => o !== house && (o.w && o.d ? box(o) < 0.35 : gap(o) < (o.kind === 'tree' ? 0.75 : o.r + 0.2)))) continue;
      spots.push({ x, y, w, d, turned, far });
    }
    spots.sort((a, b) => a.far - b.far); // nahe zuerst: Liegt schon etwas Gutes vor, muss man die weiten nicht mehr prüfen
    let best = null, least = Infinity;
    for (const { x, y, w, d, turned, far } of spots) {
      if (far >= least) break;
      let ok = true;
      for (let a = -2; ok && a <= 2; a++) for (let b = -2; ok && b <= 2; b++) { const q = [x + a * w / 4, y + b * d / 4]; ok = land.path(...q) > 0.12 && land.water(...q) > 0.5 && land.inland(...q) > 0.4 && Math.abs(land.height(...q)) < 0.02; }
      if (!ok) continue;
      const cost = far + covered(tall, x, y, w, d);
      if (cost < least) { best = { x, y, turned, house }; least = cost; }
    }
    if (best) { const o = garden(best); out.push(o); solid.push(o); }
    // Der Briefkasten steht neben der Tür: a quer dazu (positiv ist die Seite mit dem Schild), b nach vorn
    const clear = ([x, y]) => solid.every((o) => o === house || (o.kind === 'house' || o.kind === 'garden' || o.kind === 'estate' ? Math.max(Math.abs(o.x - x) - o.w / 2, Math.abs(o.y - y) - o.d / 2) > 0.25 : hypot(o.x - x, o.y - y) > (o.kind === 'tree' ? 0.7 : o.r + 0.2)));
    const beside = [[-0.95, 0.6], [-0.8, 0.45], [-0.75, 0.9], [-1.2, 0.5], [1.75, 0.6], [0.72, 1.1]].map(([a, b]) => [px + oy * a + ox * b, py - ox * a + oy * b]);
    house.postbox = beside.find(clear) ?? beside[0];
  }
  return out;
}
