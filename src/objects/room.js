// Innenräume. Jedes rechteckige Haus hat einen, man betritt ihn einfach durch die Tür.
// Gebaut wird von der Tür aus: +y zeigt nach draußen, der Raum reicht von y = 0 bis y = -D, x von L bis R.
import { RAMP } from '../palette.js';
import { hash } from '../noise.js';
import { FURNITURE, COLORS } from './furniture.js';
import { arched, boards, box, disc, frame, masonry, pane, quad, round } from '../kit.js';
import { lift } from '../home.js';
import { gallery } from './museum.js';
import { cos, sin } from '../exact.js';

const T = 0.1; // Wandstärke
const GAP = 0.36; // halbe Türbreite
const BODY = 0.13; // so viel Abstand hält eine Figur
export const SILL = 0.2; // bis zu dieser Höhe bleiben Wände stehen, die den Blick verdecken
export const CUT = 0.5; // und bis zu dieser hohe Möbel, die an solchen Wänden stehen

const set = (out, ramp, amb) => { out.ramp = ramp; out.amb = amb; };
const dark = (hour) => hour > 17.6 || hour < 6;

/** Name, Wandhöhe, Wand, Boden und Einrichtung je Gebäudeart. */
const KINDS = {
  house: { name: 'Wohnhaus', fill: home },
  home: { name: 'Leeres Haus', fill: own },
  cabin: { name: 'Blockhaus', wall: 'logs', fill: home },
  hut: { name: 'Fischerhütte', wall: 'wood', fill: hut },
  inn: { name: 'Gasthaus', late: 23.5, fill: tavern },
  shop: { name: 'Laden', wall: 'wood', fill: store },
  bakery: { name: 'Bäckerei', floor: 'stone', fill: bakehouse },
  smithy: { name: 'Schmiede', wall: 'stone', floor: 'stone', fill: forge },
  townhall: { name: 'Rathaus', high: 1.7, floor: 'stone', fill: council },
  museum: { name: 'Museum', high: 1.7, floor: 'stone', fill: gallery },
  church: { name: 'Kirche', high: 2.3, floor: 'stone', fill: chapel },
  watermill: { name: 'Wassermühle', wall: 'stone', fill: grinding },
  barn: { name: 'Scheune', high: 1.7, wall: 'wood', floor: 'earth', fill: loft },
  greenhouse: { name: 'Gewächshaus', high: 1, wall: 'glass', floor: 'earth', fill: beds },
};

/** Raum eines Gebäudes oder undefined. hall nennt den Baukörper, wenn er kleiner ist als die Grundfläche. */
export function room(o) {
  const kind = KINDS[o.type];
  if (!kind) return undefined;
  const [ox, oy] = o.out, side = ox ? o.d : o.w, deep = ox ? o.w : o.d, h = o.hall ?? { x: 0, y: 0, w: side, d: deep };
  const doorX = (o.door[0] - o.x) * oy - (o.door[1] - o.y) * ox; // Tür entlang der Front
  const x0 = h.x - h.w / 2 - doorX, x1 = x0 + h.w, D = h.d, f = frame(...o.door, o.out), high = kind.high ?? 1.35;
  const seed = Math.floor(Math.abs(o.x * 31 + o.y * 57)) + 1;
  const local = (x, y) => [(x - o.door[0]) * oy - (y - o.door[1]) * ox, (x - o.door[0]) * ox + (y - o.door[1]) * oy];
  const fresh = (items) => { const q = plan(x0 + T, x1 - T, T - D, f, seed); kind.fill(q, o, items); return q; };
  let p = fresh([]);
  const a = f.at([x0, 0, 0]), b = f.at([x1, -D, 0]);
  const who = new Map(); // wer sitzt wo: Bewohner -> {i, x, y}

  return {
    owner: o, get name() { return o.yours ? 'Dein Zuhause' : o.owned ? `Bei ${o.owned}` : o.type === 'house' && o.farm ? 'Bauernhaus' : kind.name; }, high,
    /** Neue Einrichtung für das eigene Haus, siehe home.js. Danach Lauffläche und Grafik erneuern. */
    arrange(items) { p = fresh(items); who.clear(); },
    /** Tauscht nur aus, was zu sehen ist; Plätze und Laufflächen müssen dieselben bleiben. */
    show(items) { p = fresh(items); },
    /** Was sich drinnen anschauen lässt: [{title, sub, at(), wide, high}]. */
    get cards() { return p.cards; },
    /** Rechnet zwischen Raum und Welt um. */
    local, world: (x, y) => f.at([x, y, 0]).slice(0, 2),
    /** Innenmaß in der Welt: [x0, y0, x1, y1]. */
    area: [Math.min(a[0], b[0]) + T, Math.min(a[1], b[1]) + T, Math.max(a[0], b[0]) - T, Math.max(a[1], b[1]) - T],
    within(x, y) { const [s, t] = local(x, y); return s > x0 && s < x1 && t < -0.02 && t > -D; },
    /** Darf man hier stehen? Gilt für den Raum und den Durchgang. */
    free(x, y) {
      const [s, t] = local(x, y);
      if (Math.abs(s) < GAP - 0.02 && t > -0.4 && t < 1) return true;
      return s > x0 + T + BODY && s < x1 - T - BODY && t < -T - BODY && t > T + BODY - D && !p.blocks.some(([bx, by, w, d]) => s > bx - BODY && s < bx + w + BODY && t > by - BODY && t < by + d + BODY);
    },
    /** Stelle gleich hinter der Tür. */
    entry: f.at([0, -0.7, 0]).slice(0, 2),
    ground: kind.floor ?? 'planks', get fire() { return p.fires.length > 0 || o.type === 'bakery'; }, // was man hört
    /** Wie viele Bewohner sind gerade wach hier? */
    company: () => [...who.values()].filter((s) => !p.spots[s.i].bed).length,
    get spots() { return p.spots; },
    /** Was ein Bewohner einem zeigen kann: {k, at: Stelle davor in der Welt}. */
    get sights() {
      const bed = p.spots.find((s) => s.bed), seat = p.spots.find((s) => s.act === 'sit' && !s.host);
      const by = (k, [x, y], ways) => { const at = ways.map(([a, b]) => f.at([x + a, y + b, 0]).slice(0, 2)).find((q) => this.free(...q)); return at && { k, at }; };
      return [p.fires[0] && by('fire', p.fires[0], [[0, 0.5], [0, 0.7], [-0.6, 0.4], [0.6, 0.4]]), bed && by('bed', bed.at, [[0, 1.25], [0.65, 0.4], [-0.65, 0.4], [0, 1.5], [0.65, 0], [-0.65, 0]]), seat && by('seat', seat.at, [[0, 0.45], [0.45, 0], [-0.45, 0], [0, -0.45]])].filter(Boolean);
    },
    bedtime: kind.late ?? 22,

    build(g) {
      floor(g, f, x0, x1, D, kind.floor ?? 'planks', seed);
      walls(g, f, x0, x1, D, high, SKINS[kind.wall ?? 'plaster'](seed), o.type, p.bare);
      for (const draw of p.draws) draw(g);
      if (o.porch) o.porch(g);
    },
    lamps: ({ hour }) => [
      ...p.fires.map(([x, y]) => ({ p: f.at([x, y, 0.4]), n: [0, 0, 1], r: dark(hour) ? 3 : 1.3 })),
      ...(dark(hour) ? p.lights.map(([x, y, r = 2.6]) => ({ p: f.at([x, y, 0.8]), n: [0, 0, 1], r })) : []),
    ],
    live(g, { time, calm, hour }) {
      for (const move of p.moves) move(g, { time, calm });
      for (const [x, y, wide = 0.2] of p.fires) for (let i = 0; i < 10; i++) {
        const t = calm ? i / 10 : (time * 1.4 + i / 10) % 1, s = (hash(i, 3, seed) - 0.5) * 2 * wide;
        g.ball(...f.at([x + s * (1 - t * 0.6), y, 0.14 + t * 0.34]), 0.08 * (1 - t) + 0.02, RAMP.glow, 0.62 - t * 0.45);
      }
      if (p.pot && o.soup) { // Suppentopf über dem Feuer
        const q = f.at([...p.pot, 0]);
        g.ball(q[0], q[1], 0.4, 0.14, RAMP.slate, 0.3);
        g.ball(q[0], q[1], 0.47, 0.105, RAMP.amber, 0.5);
        for (let i = 0; i < 4; i++) { const t = calm ? i / 4 : (time * 0.35 + i / 4) % 1; g.ball(q[0] + (hash(i, 6) - 0.5) * 0.12 + (calm ? 0 : Math.sin(time * 2 + i * 2) * 0.03), q[1], 0.56 + t * 0.45, 0.05 * (1 - t) + 0.012, RAMP.white, 0.5); }
      }
      for (const [x, y, z] of p.candles) {
        const q = f.at([x, y, z]);
        g.ball(q[0], q[1], q[2] + 0.05, 0.035, RAMP.white, 0.4);
        if (dark(hour)) g.ball(q[0], q[1], q[2] + 0.13 + (calm ? 0 : Math.sin(time * 9 + x * 5) * 0.008), 0.04, RAMP.glow, 0.7);
      }
    },

    guests: [], // Stellen, an denen Spieler sitzen oder liegen
    /** Hat ein Bewohner diesen Platz? */
    taken: (x, y) => [...who.values()].some((s) => { const q = f.at([...p.spots[s.i].at, 0]); return Math.abs(q[0] - x) + Math.abs(q[1] - y) < 0.2; }),
    /** Platz für einen Bewohner: der Wirt hinter die Theke, Gäste auf die übrigen Stühle, nachts ins Bett. */
    seat(v, resident, asleep, dt) {
      const mine = (s) => { const [x, y] = f.at([...s.at, 0]); return this.guests.some((q) => Math.abs(q[0] - x) + Math.abs(q[1] - y) < 0.2); }; // da sitzt schon ein Spieler
      const fits = (s) => !!s.bed === asleep && (resident || !s.host) && !mine(s), dozes = (s) => asleep && !s.bed && !s.host && s.act === 'sit' && !mine(s);
      let own = who.get(v);
      if (own && !fits(p.spots[own.i]) && !dozes(p.spots[own.i])) { who.delete(v); own = undefined; }
      if (!own) {
        const taken = new Set([...who.values()].map((s) => s.i)), order = p.spots.map((s, i) => i).sort((m, n) => !!p.spots[n].host - !!p.spots[m].host);
        const i = order.find((i) => !taken.has(i) && fits(p.spots[i])) ?? (this.guests.length ? order.find((i) => !taken.has(i) && dozes(p.spots[i])) : undefined);
        if (i === undefined) return null;
        const at = dt === null ? f.at([...p.spots[i].at, 0]) : f.at([0, -0.4, 0]); // war er schon da oder kommt er gerade herein?
        who.set(v, own = { i, x: at[0], y: at[1] });
      }
      const s = p.spots[own.i], to = v.leads ?? f.at([...s.at, 0]), dx = to[0] - own.x, dy = to[1] - own.y, far = Math.hypot(dx, dy), shown = !!v.leads, k = far < 0.02 ? 1 : Math.min(1, (dt ?? 1) / far);
      own.x += dx * k; own.y += dy * k; own.seen = true;
      return { x: own.x, y: own.y, z: s.bed && k === 1 && !shown ? 0.3 : 0, walking: k < 1, act: k < 1 || shown ? '' : s.bed ? 'sleep' : s.act ?? '', face: k < 1 ? [dx / far, dy / far] : f.dir([...s.face, 0]).slice(0, 2) };
    },
    /** Stehplatz an der Tür für einen Besucher. */
    stood() { const [x, y] = f.at([0.3, -0.75, 0]); return { x, y, z: 0, walking: false, act: '', face: f.dir([0, -1, 0]).slice(0, 2) }; },
    /** Gibt Plätze frei, deren Leute gegangen sind; einmal je Bild. */
    sweep() { for (const [v, s] of who) { if (!s.seen) who.delete(v); s.seen = false; } },
    clear() { who.clear(); },
  };
}

// --- Hülle ---------------------------------------------------------------------

const SKINS = {
  plaster: (seed) => (U, V, out) => (V < 3 || U % 26 < 2 ? set(out, RAMP.bark, 0.2) : set(out, RAMP.plaster, 0.42 + (hash(U >> 1, V >> 1, seed) - 0.5) * 0.08)),
  wood: (seed) => boards(RAMP.bark, 0.38, seed, 5),
  stone: (seed) => masonry(RAMP.stone, 0.3, seed),
  logs: (seed) => (U, V, out) => set(out, RAMP.bark, V % 5 === 0 ? 0.12 : 0.26 + (V % 5) * 0.045 + (hash(U >> 3, Math.floor(V / 5), seed) - 0.5) * 0.06),
  glass: () => (U, V, out) => (V < 4 ? set(out, RAMP.stone, 0.3) : U % 11 === 0 || V > 17 ? set(out, RAMP.white, 0.44) : set(out, RAMP.glass, (U + V) % 13 < 2 ? 0.85 : 0.62)),
};

function floor(b, f, x0, x1, D, kind, seed) {
  const w = x1 - x0;
  quad(b, f, [x0, -D, 0.02], [w, 0, 0], [0, D, 0], [0, 0, 1], (u, v, out) => {
    const X = Math.floor(u * w * 16), Y = Math.floor(v * D * 16);
    if (kind === 'planks') { const k = Math.floor(Y / 5), s = X + Math.floor(hash(k, 1, seed) * 30); return set(out, RAMP.bark, Y % 5 === 0 || s % 30 === 0 ? 0.2 : 0.34 + hash(k, Math.floor(s / 30), seed) * 0.12); }
    if (kind === 'stone') { const k = Y >> 3, s = X + (k % 2) * 4; return set(out, RAMP.stone, Y % 8 === 0 || s % 8 === 0 ? 0.16 : 0.27 + hash(s >> 3, k, seed) * 0.12); }
    const straw = hash(X, Y, seed) < 0.12;
    set(out, straw ? RAMP.straw : RAMP.soil, straw ? 0.4 : 0.24 + hash(X >> 1, Y >> 1, seed) * 0.12);
  }, [w * 16, D * 16]);
}

/**
 * Vier Wände mit Türöffnung. Sie sind rundum gebaut: Was den Blick in den Raum verdeckt, schneidet der Shader weg,
 * stehen bleibt dann nur der Sockel bis SILL. Deshalb stimmt es aus jeder Blickrichtung.
 */
function walls(b, f, x0, x1, D, high, skin, type, bare) {
  const churchy = type === 'church', faces = (side, len, shift) => (U, V, out, face) => {
    if (type !== 'greenhouse' && face === INNER[side] && !bare.has(side)) {
      const bay = len * 16 / Math.max(1, Math.round(len / 1.5)), m = (U + shift) % bay;
      if (churchy ? arched(m, V, bay / 2, 14, 4, 20, out, 0.4) : pane(m, V, Math.round(bay / 2), 9, 4, 12, out, 0.99)) { if (out.ramp === RAMP.glass) { out.ramp = RAMP.white; out.amb = 0.62; } out.on = -1; return; }
    }
    skin(U, V, out);
  };
  const part = (side, [x, y, z], [w, d, h], len, shift = 0) => {
    box(b, f, [x, y, z], [w, d, h], faces(side, len, shift), [RAMP.bark, 0.24]);
    if (z === 0) quad(b, f, [x, y, SILL], [w, 0, 0], [0, d, 0], [0, 0, 1], [RAMP.bark, 0.24]); // Schnittfläche des Sockels
  };
  part('back', [x0, -D, 0], [x1 - x0, T, high], x1 - x0);
  part('left', [x0, T - D, 0], [T, D - T, high], D);
  part('right', [x1 - T, T - D, 0], [T, D - T, high], D);
  part('front', [x0 + T, -T, 0], [-GAP - x0 - T, T, high], -GAP - x0);
  part('front', [GAP, -T, 0], [x1 - T - GAP, T, high], x1 - GAP);
  if (high > 1.2) box(b, f, [-GAP, -T, 1.15], [2 * GAP, T, high - 1.15], [RAMP.bark, 0.22]);
  for (const s of [-1, 1]) box(b, f, [s * GAP - 0.03, -T - 0.02, 0], [0.06, T + 0.04, 1.15], [RAMP.bark, 0.3]);
}
const INNER = { back: 'front', front: 'back', left: 'right', right: 'left' };

// --- Einrichtung ---------------------------------------------------------------

/** Sammelt Möbel, belegte Flächen und Plätze eines Raums. B ist die Rückwand, y wächst zur Tür. */
function plan(L, R, B, f, seed) {
  const p = { L, R, B, f, seed, blocks: [], draws: [], spots: [], fires: [], lights: [], candles: [], moves: [], cards: [], pot: null, bare: new Set() };
  const wood = boards(RAMP.bark, 0.34, seed), block = (...r) => { p.blocks.push(r); };
  const put = (draw) => { p.draws.push(draw); };
  /** Schnittfläche in einem hohen Möbel, sichtbar nur, wenn es abgeschnitten ist. */
  const lid = p.lid = (b, x, y, w, d, look = [RAMP.bark, 0.3]) => quad(b, f, [x, y, CUT - 0.005], [w, 0, 0], [0, d, 0], [0, 0, 1], look);
  /** Quader als Möbel. */
  p.solid = (x, y, w, d, h, look = wood, top = [RAMP.bark, 0.42], z = 0) => { if (z < 0.6) block(x, y, w, d); put((b) => { box(b, f, [x, y, z], [w, d, h], look, top); if (z + h > CUT) lid(b, x, y, w, d, top); }); };
  p.block = block; p.put = put;
  p.spot = (x, y, face = [0, 1], more = {}) => p.spots.push({ at: [x, y], face, ...more });
  p.rug = (x, y, w, d, ramp) => put((b) => quad(b, f, [x, y, 0.03], [w, 0, 0], [0, d, 0], [0, 0, 1], (u, v, out) => {
    const X = Math.floor(u * w * 16), Y = Math.floor(v * d * 16), e = Math.min(X, Y, Math.floor(w * 16) - 1 - X, Math.floor(d * 16) - 1 - Y);
    set(out, e === 1 || (e > 3 && (X + Y) % 6 === 0) ? RAMP.yellow : ramp, e === 1 ? 0.4 : 0.32);
  }, [w * 16, d * 16]));
  /** Bett, Kopfende an der Rückwandseite. */
  p.bed = (x, y, ramp) => {
    block(x, y, 0.7, 1.25);
    put((b) => {
      box(b, f, [x, y, 0], [0.7, 1.25, 0.2], wood);
      box(b, f, [x, y, 0], [0.7, 0.07, 0.48], wood, [RAMP.bark, 0.4]);
      box(b, f, [x + 0.04, y + 0.07, 0.2], [0.62, 1.12, 0.09], [ramp, 0.34], (u, v, out) => (v < 0.3 ? set(out, RAMP.white, u > 0.15 && u < 0.85 && v > 0.04 && v < 0.24 ? 0.5 : 0.4) : set(out, ramp, Math.floor(v * 18) % 4 === 0 ? 0.46 : 0.34)));
    });
    p.spots.push({ at: [x + 0.35, y + 0.27], face: [0, 1], bed: true });
  };
  p.stool = (x, y, face, more) => { put((b) => round(b, f, [x, y], 0, 0.2, () => 0.13, (a, z, out) => set(out, RAMP.bark, 0.26), { sides: 8, cap: [RAMP.bark, 0.42] })); p.spot(x, y, face, { act: 'sit', ...more }); };
  p.table = (x, y, w, d, candle = true) => {
    block(x, y, w, d);
    put((b) => {
      for (const [a, c] of [[0.03, 0.03], [w - 0.1, 0.03], [0.03, d - 0.1], [w - 0.1, d - 0.1]]) box(b, f, [x + a, y + c, 0], [0.07, 0.07, 0.36], [RAMP.bark, 0.2]);
      box(b, f, [x, y, 0.36], [w, d, 0.05], wood, [RAMP.bark, 0.46]);
      for (let i = 0; i < 3; i++) box(b, f, [x + 0.1 + hash(i, 1, seed) * (w - 0.25), y + 0.08 + hash(i, 2, seed) * (d - 0.22), 0.41], [0.08, 0.08, 0.08], [i ? RAMP.white : RAMP.yellow, 0.4]);
    });
    if (candle) p.candles.push([x + w / 2, y + d / 2, 0.41]);
  };
  /** Kamin an der Rückwand. */
  p.hearth = (x, w = 0.95) => {
    const stone = masonry(RAMP.stone, 0.3, seed + 3), m = Math.floor(w * 8);
    block(x, B, w, 0.42);
    put((b) => {
      lid(b, x, B, w, 0.34);
      box(b, f, [x, B, 0], [w, 0.34, 0.95], (U, V, out, side) => { const a = Math.abs(U + 0.5 - m); if (side === 'front' && V < 13 - (a > m - 5 ? 2 : 0) && a < m - 3) return set(out, RAMP.bark, 0.04); stone(U, V, out); }, [RAMP.bark, 0.4]);
      box(b, f, [x + w / 2 - 0.22, B, 0.95], [0.44, 0.24, 0.4], stone);
      box(b, f, [x, B + 0.34, 0], [w, 0.12, 0.05], [RAMP.stone, 0.34]);
      for (const s of [-0.12, 0.04]) box(b, f, [x + w / 2 + s, B + 0.36, 0.05], [0.09, 0.1, 0.07], [RAMP.bark, 0.14]);
      for (let i = 0; i < 3; i++) box(b, f, [x + 0.12 + i * (w - 0.3) / 2, B + 0.1, 1], [0.08, 0.08, 0.1], [i === 1 ? RAMP.tile : RAMP.glass, 0.4]);
    });
    p.fires.push([x + w / 2, B + 0.4, w * 0.2]);
  };
  /** Regal an einer Wand; along: 'x' an der Rückwand, 'y' an einer Seitenwand. goods(i, reihe) nennt [Rampe, Helligkeit]. */
  p.shelf = (x, y, len, along, goods, high = 1.05) => {
    const w = along === 'x' ? len : 0.26, d = along === 'x' ? 0.26 : len, front = along === 'x' ? 'front' : x < 0 ? 'right' : 'left';
    block(x, y, w, d);
    put((b) => { lid(b, x, y, w, d); box(b, f, [x, y, 0], [w, d, high], (U, V, out, side) => {
      if (side !== front) return wood(U, V, out);
      const row = Math.floor(V / 7), v = V % 7, i = Math.floor(U / 4), u = U % 4;
      if (v === 0 || U === 0 || U >= len * 16 - 1) return set(out, RAMP.bark, 0.36);
      const g = goods(i, row), tall = 3 + Math.floor(hash(i, row, seed) * 3);
      if (g && u < 3 && v <= tall) return set(out, g[0], g[1] + (u === 1 ? 0.08 : 0));
      set(out, RAMP.bark, 0.1);
    }, [RAMP.bark, 0.4]); });
  };
  p.barrel = (x, y, h = 0.5) => { block(x - 0.18, y - 0.18, 0.36, 0.36); put((b) => round(b, f, [x, y], 0, h, (z) => 0.17 + 0.05 * sin(z / h * 3.1), (a, z, out) => { const V = z / h; set(out, Math.abs(V - 0.25) < 0.06 || Math.abs(V - 0.75) < 0.06 ? RAMP.slate : RAMP.bark, 0.24 + hash(Math.floor(a * 14), 2, seed) * 0.12); }, { sides: 10, step: 0.12, cap: [RAMP.bark, 0.4] })); };
  p.sack = (x, y, ramp = RAMP.white) => { block(x - 0.16, y - 0.14, 0.32, 0.28); put((b) => { b.addBall(...f.at([x, y, 0.15]), 0.18, ramp, 0.34); b.addBall(...f.at([x, y, 0.34]), 0.09, ramp, 0.4); }); };
  p.chest = (x, y) => p.solid(x, y, 0.5, 0.32, 0.28, (U, V, out) => set(out, V === 3 || U === 1 || U === 6 ? RAMP.yellow : RAMP.bark, V === 3 ? 0.3 : 0.28));
  /** Bild oder Tafel an der Rückwand. */
  p.hang = (x, z, w, h, look) => put((b) => box(b, f, [x, B, z], [w, 0.05, h], look, [RAMP.bark, 0.3]));
  p.wood = wood;
  return p;
}
const books = (seed) => (i, row) => (hash(i, row, seed + 7) < 0.85 ? [[RAMP.tile, RAMP.leaf, RAMP.paint, RAMP.umber, RAMP.yellow][Math.floor(hash(i, row, seed) * 5)], 0.28] : null);

/** Wohnstube; o.floors > 1 bekommt eine Leiter nach oben. */
function home(p, o) {
  const { L, R, B, seed } = p, cloth = [RAMP.tile, RAMP.paint, RAMP.leaf, RAMP.blossom][Math.floor(hash(seed, 5) * 4)], flip = o.type !== 'cabin' && hash(seed, 6) < 0.5;
  const X = (x, w) => (flip ? L + R - x - w : x); // spiegelt die Einrichtung
  p.bare.add('back');
  p.bed(X(L + 0.04, 0.7), B + 0.03, cloth);
  if (R - L > 3.5) p.bed(X(L + 0.84, 0.7), B + 0.03, cloth);
  p.hearth(X(R - 1.05, 0.95));
  const tx = X(R - 0.95, 0.65), ty = -1.05;
  p.table(tx, ty, 0.65, 0.5);
  p.stool(tx + 0.32, ty - 0.2, [0, 1]);
  p.stool(flip ? tx + 0.85 : tx - 0.2, ty + 0.25, [flip ? -1 : 1, 0]);
  p.shelf(X(L, 0.26), -0.95, 0.7, 'y', (i, row) => [[RAMP.white, RAMP.tile, RAMP.glass, RAMP.straw][Math.floor(hash(i, row, seed) * 4)], 0.36], 0.8);
  p.rug(-0.55, B + 1.4, 1.1, 0.6, o.type === 'cabin' ? RAMP.umber : cloth);
  p.lights.push([(L + R) / 2, B / 2, 3]);
  if (o.floors > 1) p.put((b) => { const x = X(R - 0.12, 0.05), y = B + 0.62; for (const d of [0, 0.32]) box(b, p.f, [x, y + d, 0], [0.05, 0.05, 1.34], [RAMP.bark, 0.36]); for (let k = 1; k < 7; k++) box(b, p.f, [x, y, k * 0.19], [0.05, 0.36, 0.04], [RAMP.bark, 0.44]); });
}
/** Eigenes Haus: nur, was man selbst hineingestellt hat. */
function own(p, o, items) {
  p.bare.add('back');
  p.lights.push([0, p.B / 2, 2.2]);
  for (const { k, x, y, r, c } of items) {
    const it = FURNITURE[k], turn = [[0, 1], [1, 0], [0, -1], [-1, 0]][r], q = frame(x, y, turn), [w, d] = r % 2 ? [it.d, it.w] : [it.w, it.d];
    const here = (list, to) => { for (const [a, b, ...more] of list ?? []) to.push([...q.at([a, b, 0]).slice(0, 2), ...more]); };
    if (!it.flat && !it.soft) p.block(x - w / 2, y - d / 2, w, d);
    const z = it.small ? lift(items, items.find((q) => q.k === k && q.x === x && q.y === y)) : 0;
    if (k === 'stove') p.pot = q.at([0, 0.3, 0]).slice(0, 2);
    p.put((b) => it.draw(b, frame(...p.f.at([x, y, 0]).slice(0, 2), p.f.dir([...turn, 0]).slice(0, 2), z), COLORS[c][1], 7));
    if (it.spot) { const { at, ...more } = it.spot; p.spot(...q.at([...at, 0]).slice(0, 2), turn, more); }
    here(it.lights, p.lights); here(it.candles, p.candles); here(it.fires, p.fires);
  }
}
function hut(p) {
  const { L, R, B } = p;
  p.bed(L + 0.04, B + 0.03, RAMP.paint);
  p.table(R - 0.6, B + 0.35, 0.55, 0.5);
  p.stool(R - 0.32, B + 1.05, [0, -1]);
  p.barrel(R - 0.24, -0.45); p.chest(L + 0.03, -0.6);
  p.put((b) => quad(b, p.f, [L + 0.01, B + 1.4, 0.35], [0, 0.95, 0], [0, 0, 0.85], [1, 0, 0], (u, v, out) => { // Netz an der Wand
    const X = Math.floor(u * 15), Y = Math.floor(v * 17);
    if ((X + Y) % 4 && (X - Y + 40) % 4) return false;
    set(out, RAMP.straw, 0.34);
  }, [15, 17]));
  p.lights.push([(L + R) / 2, B / 2, 2.6]);
}
function tavern(p) {
  const { L, R, B, seed } = p;
  p.bare.add('back');
  // Theke mit Fässern dahinter
  p.solid(L + 0.3, B + 0.85, 1.75, 0.3, 0.5, boards(RAMP.umber, 0.32, seed), [RAMP.bark, 0.5]);
  p.shelf(L + 0.02, B, 0.9, 'x', (i, row) => (row ? [[RAMP.glass, RAMP.yellow, RAMP.leaf][i % 3], 0.4] : [RAMP.bark, 0.3]), 1.2);
  p.barrel(L + 1.2, B + 0.22, 0.6); p.barrel(L + 1.65, B + 0.22, 0.6);
  p.spot(L + 1.1, B + 0.6, [0, 1], { host: true });
  for (const x of [0.55, 1.1, 1.6]) p.put((b) => box(b, p.f, [L + x, B + 0.95, 0.5], [0.08, 0.08, 0.1], [RAMP.yellow, 0.4], [RAMP.white, 0.5]));
  p.hearth(R - 1.2, 1.1);
  for (const [x, y] of [[R - 1.15, -1.95], [R - 1.15, -0.85], [L + 0.45, -1.15]]) {
    p.table(x, y, 0.75, 0.45);
    p.stool(x + 0.2, y - 0.2, [0, 1]); p.stool(x + 0.56, y + 0.65, [0, -1]);
    if (x > 0) p.stool(x - 0.2, y + 0.22, [1, 0]); else p.stool(x + 0.95, y + 0.22, [-1, 0]);
  }
  p.lights.push([L + 1.1, B + 1.4, 3], [R - 0.8, -1.2, 3]);
}
function store(p) {
  const { L, R, B, seed } = p, goods = (i, row) => [[RAMP.tile, RAMP.yellow, RAMP.leaf, RAMP.blossom, RAMP.paint, RAMP.straw][Math.floor(hash(i >> 1, row, seed) * 6)], 0.36];
  p.bare.add('back'); p.bare.add('left'); p.bare.add('right');
  p.shelf(L, B, R - L, 'x', goods, 1.3);
  p.shelf(L, B + 1.3, 1.3, 'y', goods); p.shelf(R - 0.26, B + 1.3, 1.3, 'y', goods);
  p.solid(L + 0.75, B + 0.85, R - L - 1.5, 0.32, 0.48, boards(RAMP.umber, 0.34, seed), [RAMP.bark, 0.5]);
  p.put((b) => { box(b, p.f, [0.25, B + 0.93, 0.48], [0.22, 0.14, 0.05], [RAMP.slate, 0.4]); box(b, p.f, [0.33, B + 0.96, 0.53], [0.06, 0.06, 0.18], [RAMP.yellow, 0.4]); }); // Waage
  p.candles.push([-0.4, B + 1, 0.48]);
  p.spot(0, B + 0.6, [0, 1], { host: true });
  p.spot(-0.35, B + 1.5, [0, -1]); p.spot(0.45, B + 1.65, [0, -1]); p.spot(R - 0.6, B + 2.2, [1, 0]);
  p.sack(L + 0.35, -0.4, RAMP.straw); p.barrel(R - 0.35, -0.42);
  p.lights.push([0, B + 1.5, 3.2]);
}
function bakehouse(p) {
  const { L, R, B, seed } = p, brick = masonry(RAMP.tile, 0.28, seed);
  p.bare.add('right'); p.bare.add('left');
  // Ofen in der rechten Wand, draußen steht die Kuppel
  p.block(R - 0.45, B + 1.2, 0.45, 1.3);
  p.put((b) => p.lid(b, R - 0.4, B + 1.2, 0.4, 1.3));
  p.put((b) => box(b, p.f, [R - 0.4, B + 1.2, 0], [0.4, 1.3, 1.05], (U, V, out, side) => { const a = Math.abs(U - 10); if (side === 'left' && V > 5 && a < 6 && V < 14 - (a > 3 ? 2 : 0)) return V < 8 ? set(out, RAMP.glow, 0.2 + hash(U, V, seed) * 0.5) : set(out, RAMP.bark, 0.04); brick(U, V, out); }, [RAMP.tile, 0.36]));
  p.lights.push([R - 0.7, B + 1.85, 2.4]);
  p.table(-0.75, B + 1.35, 1.1, 0.6, false);
  p.put((b) => { for (let i = 0; i < 4; i++) b.addBall(...p.f.at([-0.55 + i * 0.24, B + 1.65 + (i % 2) * 0.12, 0.45]), 0.09, i < 2 ? RAMP.white : RAMP.straw, 0.42); });
  p.spot(-0.2, B + 1.1, [0, 1], { host: true, act: 'hoe' });
  p.shelf(L, B + 1, 1.7, 'y', (i, row) => [i % 3 ? RAMP.straw : RAMP.bark, 0.42], 1.05);
  p.sack(L + 0.25, B + 0.25); p.sack(L + 0.62, B + 0.22); p.sack(L + 0.42, B + 0.55);
  p.bed(R - 0.75, B + 0.03 - 0.02, RAMP.yellow);
  p.spot(-0.5, -0.75, [0, -1]); p.spot(0.55, -0.9, [0, -1]);
  p.lights.push([-0.3, B + 2, 2.8]);
}
function forge(p) {
  const { L, R, B, seed } = p;
  p.bed(L + 0.04, B + 0.03, RAMP.umber);
  p.solid(R - 0.45, B + 0.5, 0.45, 1.5, 0.42, p.wood, [RAMP.bark, 0.44]);
  p.put((b) => { for (const [i, y] of [0.7, 1.1, 1.5].entries()) box(b, p.f, [R - 0.35, B + y, 0.42], [0.2, i === 1 ? 0.3 : 0.12, 0.08], [RAMP.slate, 0.4]); });
  p.table(-0.45, B + 0.45, 0.7, 0.5); p.stool(-0.1, B + 1.2, [0, -1]);
  p.barrel(L + 0.25, -0.5); p.chest(R - 0.55, -0.55);
  p.hang(-0.5, 0.75, 0.9, 0.42, (U, V, out) => (U % 4 === 1 && V > 1 ? set(out, V > 5 ? RAMP.slate : RAMP.bark, 0.42) : set(out, RAMP.bark, 0.16)));
  p.lights.push([0, B / 2, 3]);
}
function council(p) {
  const { L, R, B, seed } = p;
  p.bare.add('back');
  p.rug(-0.4, B + 0.5, 0.8, -B - 0.7, RAMP.tile);
  p.solid(-0.75, B + 0.75, 1.5, 0.45, 0.48, boards(RAMP.umber, 0.32, seed), [RAMP.bark, 0.5]);
  p.candles.push([-0.6, B + 0.95, 0.48], [0.6, B + 0.95, 0.48]);
  p.put((b) => box(b, p.f, [-0.2, B + 0.88, 0.48], [0.36, 0.22, 0.03], [RAMP.white, 0.5]));
  p.spot(0, B + 0.45, [0, 1], { host: true, act: 'sit' });
  p.hang(-0.55, 0.55, 1.1, 1, (U, V, out) => { // Wappenbehang
    const a = Math.abs(U + 0.5 - 8.8), v = V - 5;
    if (v > 0 && v < 11 && a < Math.min(5, 1 + v * 0.8)) return set(out, (U < 9) === (v > 5) ? RAMP.paint : RAMP.yellow, 0.42);
    set(out, RAMP.tile, a > 7.5 ? 0.46 : 0.3);
  });
  p.shelf(L, B + 0.1, 1.4, 'x', books(seed), 1.3); p.shelf(R - 1.4, B + 0.1, 1.4, 'x', books(seed + 1), 1.3);
  for (const s of [-1, 1]) for (const y of [B + 1.9, B + 2.6, B + 3.3]) {
    const x = s < 0 ? L + 0.35 : 0.65, w = R - 1;
    p.solid(x, y, w, 0.22, 0.2);
    p.spot(x + w * 0.3, y + 0.12, [0, -1], { act: 'sit' }); p.spot(x + w * 0.75, y + 0.12, [0, -1], { act: 'sit' });
  }
  p.lights.push([L + 1, B / 2, 3], [R - 1, B / 2, 3], [0, B + 1, 2.4]);
}
function chapel(p) {
  const { L, R, B } = p;
  p.bare.add('back');
  p.rug(-0.35, B + 1.2, 0.7, -B - 1.4, RAMP.tile);
  p.solid(L, B, R - L, 1.1, 0.08, [RAMP.stone, 0.3], [RAMP.stone, 0.4]); p.blocks.pop(); // Stufe zum Altar
  p.solid(-0.6, B + 0.3, 1.2, 0.42, 0.5, (U, V, out) => set(out, V > 5 ? RAMP.white : RAMP.stone, V > 5 ? 0.46 - (U % 5 === 0 ? 0.08 : 0) : 0.3), [RAMP.white, 0.52]);
  p.candles.push([-0.45, B + 0.5, 0.5], [0.45, B + 0.5, 0.5]);
  p.put((b) => { box(b, p.f, [-0.05, B + 0.02, 0.9], [0.1, 0.06, 0.95], [RAMP.yellow, 0.45]); box(b, p.f, [-0.3, B + 0.02, 1.45], [0.6, 0.06, 0.1], [RAMP.yellow, 0.45]); });
  p.spot(0, B + 0.95, [0, 1], { host: true });
  for (let y = B + 2; y < -1; y += 0.8) for (const [x, w] of [[L + 0.12, -0.5 - L], [0.38, R - 0.5]]) {
    p.block(x, y, w, 0.24);
    p.put((b) => { box(b, p.f, [x, y, 0], [w, 0.22, 0.2], p.wood); box(b, p.f, [x, y + 0.2, 0], [w, 0.05, 0.45], p.wood, [RAMP.bark, 0.42]); });
    p.spot(x + w * 0.3, y + 0.1, [0, -1], { act: 'sit' }); p.spot(x + w * 0.72, y + 0.1, [0, -1], { act: 'sit' });
  }
  p.lights.push([0, B + 1, 3], [0, B + 3.4, 3], [0, -1.2, 2.4]);
}
function grinding(p) {
  const { L, R, B, seed } = p;
  p.bare.add('back');
  p.bed(L + 0.04, -1.45, RAMP.paint);
  p.block(-0.65, B + 0.2, 1.3, 1.2);
  p.put((b) => { // Mahlwerk: Holzgestell, zwei Mühlsteine, Trichter
    box(b, p.f, [-0.65, B + 0.2, 0], [1.3, 1.2, 0.3], p.wood, [RAMP.bark, 0.38]);
    const stone = (a, z, out) => set(out, RAMP.stone, 0.3 + hash(Math.floor(a * 40), Math.floor(z * 20), seed) * 0.1);
    round(b, p.f, [0, B + 0.8], 0.3, 0.46, () => 0.52, stone, { step: 0.2, cap: [RAMP.stone, 0.4] });
    round(b, p.f, [0, B + 0.8], 0.48, 0.64, () => 0.48, stone, { step: 0.2, cap: [RAMP.stone, 0.46] });
    box(b, p.f, [-0.2, B + 0.6, 0.85], [0.4, 0.4, 0.28], p.wood, [RAMP.straw, 0.4]);
    box(b, p.f, [-0.05, B, 0.7], [0.1, 0.65, 0.1], [RAMP.bark, 0.24]);
    for (const x of [-0.6, 0.52]) box(b, p.f, [x, B + 0.75, 0.3], [0.08, 0.08, 0.9], [RAMP.bark, 0.28]);
  });
  p.sack(R - 0.25, B + 0.3); p.sack(R - 0.62, B + 0.25); p.sack(R - 0.3, B + 0.65); p.sack(R - 0.25, B + 1.05, RAMP.straw);
  p.spot(0.35, B + 1.65, [0, -1], { host: true, act: 'hoe' });
  p.table(R - 0.7, -0.75, 0.6, 0.45); p.stool(R - 0.4, -0.98, [0, 1]);
  p.lights.push([0, B + 1.6, 3.2]);
}
function loft(p) {
  const { L, R, B, seed } = p, bale = (U, V, out) => set(out, RAMP.straw, U % 9 === 4 ? 0.14 : 0.26 + hash(U, V, seed) * 0.18);
  for (const [x, y, z] of [[L, B, 0], [L + 0.75, B, 0], [L, B + 0.5, 0], [L + 0.35, B + 0.1, 0.36], [R - 0.75, B, 0], [R - 0.75, B + 0.55, 0], [R - 0.75, B + 0.2, 0.36]]) p.solid(x, y, 0.72, 0.48, 0.35, bale, [RAMP.straw, 0.42], z);
  p.barrel(R - 0.3, -0.6); p.barrel(R - 0.3, -1.05); p.sack(L + 0.3, -0.5, RAMP.straw); p.sack(L + 0.3, -0.9, RAMP.straw);
  p.put((b) => { for (const [i, y] of [-2, -1.75, -1.5].entries()) { box(b, p.f, [L + 0.02, y, 0.1], [0.05, 0.05, 1.1], [RAMP.bark, 0.4]); box(b, p.f, [L + 0.02, y - 0.08, i % 2 ? 0.1 : 1.1], [0.05, 0.2, 0.12], [RAMP.slate, 0.36]); } });
  p.spot(0, B + 1.4, [0, 1], { act: 'hoe' }); p.spot(-0.6, B + 2, [1, 0]);
  p.lights.push([0, B / 2, 3]);
}
function beds(p) {
  const { L, R, B, seed } = p;
  for (const [x, k] of [[L, 0], [R - 0.75, 1]]) {
    p.solid(x, B + 0.05, 0.75, -B - 0.7, 0.18, [RAMP.bark, 0.3], [RAMP.soil, 0.26]);
    p.put((b) => {
      for (let y = B + 0.3, i = 0; y < -0.8; y += 0.4, i++) for (const s of [0.2, 0.55]) {
        const q = p.f.at([x + s, y, 0.3]), kind = Math.floor(hash(i >> 1, k, seed) * 3);
        b.addBall(...q, 0.17, RAMP.leaf, 0.42);
        if (kind === 1) b.addBall(q[0], q[1], 0.46, 0.13, RAMP.grass, 0.46);
        else for (let j = 0; j < 3; j++) b.addBall(q[0] + cos(j * 2.1 + i) * 0.13, q[1] + sin(j * 2.1 + i) * 0.13, 0.38, 0.055, kind ? RAMP.tile : RAMP.yellow, 0.44);
      }
    });
  }
  p.spot(0, B + 0.8, [-1, 0], { act: 'hoe' }); p.spot(0, B + 1.9, [1, 0], { act: 'hoe' });
  p.lights.push([0, B / 2, 3]);
}
