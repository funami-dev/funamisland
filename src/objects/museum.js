// Museum: helles Haus mit Säulen und Giebel, drinnen zwei Aquarien und Sockel für die Funde vom Strand.
import { RAMP } from '../palette.js';
import { hash } from '../noise.js';
import { arched, box, DIRS, frame, hall, masonry, quad, round, shingles } from '../kit.js';
import { hypot } from '../exact.js';
import { sprite } from '../sprite.js';
import { FINDS } from '../beach.js';
import { FISH } from '../fish.js';
import { BUGS } from '../bugs.js';
import { FISHES } from './fishes.js';
import { INSECTS } from './insects.js';
import { relic } from './furniture.js';

const set = (out, ramp, amb) => { out.ramp = ramp; out.amb = amb; };
const lit = (hour) => hour > 17.6 || hour < 5.6;
const W = 6.8, D = 5.2, H = 2.35, RISE = 1.25;
const SHELL = ['...x.x.x...', '.x.x.x.x.x.', 'x.xxx.xxx.x', 'xx.xx.xx.xx', '.xxxx.xxxx.', '..xxx.xxx..', '....xxx....', '...xxxxx...'];

export function museum({ x = 0, y = 0, front = 'south', seed = 1 } = {}) {
  const out = DIRS[front], f = frame(x, y, out), across = out[0] !== 0, stone = masonry(RAMP.white, 0.36, seed), base = masonry(RAMP.stone, 0.3, seed + 1), fy = D / 2;
  return {
    x, y, w: across ? D : W, d: across ? W : D, door: f.at([0, fy, 0]).slice(0, 2), out, r: hypot(W, D) / 2 + 0.5, h: 4, kind: 'house', type: 'museum',
    build(b) {
      hall(b, f, {
        w: W, d: D, h: H, rise: RISE, roof: shingles(RAMP.slate, seed),
        wall(side, U, V, o, wide) {
          const c = wide / 2, a = Math.abs(U + 0.5 - c);
          if (V < 5) return base(U, V, o);
          if (side === 'front' && V < 30 && a < 8) { // Portal
            const r = hypot(a, Math.max(0, V - 21));
            if (r < 6.4) return set(o, RAMP.timber, a < 0.8 ? 0.06 : (U + 1) % 3 === 0 ? 0.16 : 0.34);
            if (r < 8) return set(o, RAMP.stone, 0.5);
          }
          if (V > 41 && V < 46) return set(o, V === 42 ? RAMP.stone : RAMP.white, V === 42 ? 0.26 : 0.5); // Gesims
          if (V >= 46) { // Giebelfeld mit Muschel
            const u = Math.floor(U - c + 5.5), v = V - 47;
            if ((side === 'front' || side === 'back') && v >= 0 && v < 8 && SHELL[7 - v][u] === 'x') return set(o, RAMP.yellow, 0.46);
            return set(o, RAMP.paint, 0.3);
          }
          const bay = side === 'front' || side === 'back' ? [c - 32, c + 32, ...(side === 'back' ? [c] : [])] : [0.2, 0.5, 0.8].map((t) => wide * t);
          for (const m of bay) if (arched(U, V, Math.round(m), 11, 5, 20, o, 0.25)) return;
          if (side === 'front') for (const m of [c - 16, c + 16]) { // Banner: Muschel links, Fisch rechts
            const p = Math.floor(U - m + 4), v = V - 12;
            if (p >= 0 && p < 8 && v >= (p % 4 > 1 ? 1 : 0) && v < 22) { const pic = m < c ? ['..xxxx..', '.x.xx.x.', '.xxxxxx.', '..xxxx..'] : ['..xxx..x', '.xxxxxx.', '.xxxxxx.', '..xxx..x']; return v > 8 && v < 13 && pic[12 - v][p] === 'x' ? set(o, RAMP.white, 0.6) : set(o, m < c ? RAMP.tile : RAMP.glass, p === 0 || p === 7 ? 0.5 : 0.34); }
          }
          stone(U, V, o);
        },
      });
      this.porch(b); this.columns(b);
    },
    porch(b) { // Säulen und Stufen stehen auch da, wenn man drinnen ist
      for (const s of [-2.85, -1.45, 1.45, 2.85]) round(b, f, [s, fy + 0.16], 0.1, 0.42, () => 0.17, (a, z, o) => set(o, RAMP.stone, 0.42), { sides: 10, cap: [RAMP.stone, 0.5] });
      box(b, f, [-3.3, fy, 0], [6.6, 0.42, 0.1], [RAMP.stone, 0.32]); box(b, f, [-1.1, fy + 0.42, 0], [2.2, 0.24, 0.05], [RAMP.stone, 0.36]);
    },
    columns(b) {
      for (const s of [-2.85, -1.45, 1.45, 2.85]) { round(b, f, [s, fy + 0.16], 0.42, 2.05, () => 0.14, (a, z, o) => set(o, RAMP.white, Math.floor(a * 20) % 2 ? 0.34 : 0.5), { sides: 10, step: 1.7 }); box(b, f, [s - 0.2, fy, 2.05], [0.4, 0.36, 0.1], [RAMP.white, 0.44]); }
      box(b, f, [-3.2, fy, 2.15], [6.4, 0.36, 0.2], [RAMP.white, 0.46]);
    },
    lamps: ({ hour }) => (lit(hour) ? [-2.15, 0, 2.15].map((k) => ({ p: f.at([k, fy + 0.6, 0.7]), n: f.dir([0, 1, 0]), r: 2.2 })) : []),
  };
}

// --- Drinnen ---------------------------------------------------------------------

const SCALE = 1.9; // Ausgestelltes ist größer als auf dem Tisch zu Hause
/** Dasselbe Stück, nur größer: Achsen und Kugeln wachsen mit. */
function grown(b, f, s) {
  return [{ addQuad: (o, e1, e2, n, ...more) => b.addQuad(o, e1, e2, n.map((v) => v / s), ...more), addBall: (x, y, z, r, ...more) => b.addBall(x, y, z, r * s, ...more) },
    { at: ([x, y, z]) => f.at([x * s, y * s, z * s]), dir: (v) => f.dir(v).map((q) => q * s) }];
}

/** Einrichtung, siehe plan() in room.js. items: [{k, by}], was schon da ist. Sockel und Becken stehen immer, damit die Laufflächen gleich bleiben. */
export function gallery(p, o, items) {
  const { L, R, B, f, seed } = p, by = Object.fromEntries(items.map((i) => [i.k, i.by]));
  const card = (k, name) => ({ title: by[k] ? name : 'Hier ist noch Platz', sub: by[k] ? `Geschenk von ${by[k]}` : '' });
  p.bare.add('back');
  p.rug(-0.45, B + 0.5, 0.9, -B - 0.7, RAMP.paint);

  // Sockel in zwei Reihen, auf jeder Seite des Läufers vier
  Object.keys(FINDS).forEach((k, i) => {
    const x = [-2.02, -0.98, 0.98, 2.02][i % 4], y = B + (i < 4 ? 2.1 : 3.3), z = 0.4;
    p.solid(x - 0.27, y - 0.27, 0.54, 0.54, z, (U, V, out) => (V < 2 || V > 5 ? set(out, RAMP.stone, 0.44) : set(out, RAMP.white, U < 1 || U > 7 ? 0.34 : 0.42)), (u, v, out) => set(out, u < 0.12 || u > 0.88 || v < 0.12 || v > 0.88 ? RAMP.white : RAMP.paint, u < 0.12 || u > 0.88 || v < 0.12 || v > 0.88 ? 0.5 : 0.24));
    if (by[k]) {
      p.put((b) => relic(k)(...grown(b, frame(...f.at([x, y, 0]).slice(0, 2), f.dir([0, 1, 0]).slice(0, 2), z - 0.05), SCALE)));
      if (k === 'star') p.lights.push([x, y, 2]);
    }
    p.cards.push({ ...card(k, FINDS[k].name), at: () => f.at([x, y, z]), wide: 5, high: by[k] ? 12 : 4 });
  });

  // Zwei flache Schaukästen an den Seitenwänden: links Falter, rechts Käfer und Libelle
  const pins = Object.keys(BUGS), flat = pins.filter((k) => BUGS[k].flies && k !== 'dragonfly');
  for (const [x, list] of [[L + 0.02, flat], [R - 0.42, pins.filter((k) => !flat.includes(k))]]) {
    const y0 = B + 1.5, len = 2.5, high = 0.42;
    p.solid(x, y0, 0.4, len, high, (U, V, out) => set(out, RAMP.bark, V === high * 16 || U % 9 === 0 ? 0.16 : 0.32), (u, v, out) => { const X = Math.floor(u * 6.4), Y = Math.floor(v * 40), edge = X < 1 || X > 5 || Y < 1 || Y > 38; set(out, edge ? RAMP.bark : RAMP.straw, edge ? 0.24 : (X + Y) % 11 === 0 ? 0.8 : 0.6); });
    list.forEach((k, i) => {
      const at = () => f.at([x + 0.2, y0 + 0.2 + (i + 0.5) * (len - 0.4) / list.length, high + 0.01]);
      if (by[k]) p.moves.push((g) => sprite(g, at(), INSECTS[k][0][0], INSECTS[k][1]));
      p.cards.push({ ...card(k, BUGS[k].name), at, wide: 4, high: 7 });
    });
  }

  // Aquarien: links das Meer, rechts See und Fluss. Man sieht durch das Glas auf die hinteren Innenwände.
  for (const [x0, sea] of [[L + 0.5, true], [0.55, false]]) {
    const w = R - 1.05, d = 0.72, y0 = B + 0.52, z0 = 0.26, z1 = 1.12, rim = [RAMP.slate, 0.3];
    p.block(x0, y0, w, d);
    p.put((b) => {
      box(b, f, [x0, y0, 0], [w, d, z0], (U, V, out) => set(out, RAMP.bark, V === 4 || U % 11 === 0 ? 0.16 : 0.32), (u, v, out) => { const X = Math.floor(u * w * 16), Y = Math.floor(v * d * 16); set(out, sea ? RAMP.sand : RAMP.stone, 0.4 + hash(X, Y, seed) * 0.2); });
      const water = (u, v, out) => { const V = Math.floor(v * 17), U = Math.floor(u * 45); set(out, sea ? RAMP.paint : RAMP.glass, (sea ? 0.4 : 0.3) + v * 0.24 + ((U + V * 2) % 15 < 2 ? 0.08 : 0)); };
      const e = 0.03, h = z1 - z0 - 0.08, X0 = x0 + e, Y0 = y0 + e, X1 = x0 + w - e, Y1 = y0 + d - e;
      quad(b, f, [X0, Y0, z0], [w - 2 * e, 0, 0], [0, 0, h], [0, 1, 0], water, [w * 16, h * 19.6]); quad(b, f, [X0, Y1, z0], [w - 2 * e, 0, 0], [0, 0, h], [0, -1, 0], water, [w * 16, h * 19.6]);
      quad(b, f, [X0, Y0, z0], [0, d - 2 * e, 0], [0, 0, h], [1, 0, 0], water, [d * 16, h * 19.6]); quad(b, f, [X1, Y0, z0], [0, d - 2 * e, 0], [0, 0, h], [-1, 0, 0], water, [d * 16, h * 19.6]);
      for (const [a, c] of [[x0, y0], [x0 + w - 0.05, y0], [x0, y0 + d - 0.05], [x0 + w - 0.05, y0 + d - 0.05]]) box(b, f, [a, c, z0], [0.05, 0.05, z1 - z0], rim);
      for (const c of [y0, y0 + d - 0.05]) box(b, f, [x0, c, z1 - 0.05], [w, 0.05, 0.05], rim);
      for (const a of [x0, x0 + w - 0.05]) box(b, f, [a, y0, z1 - 0.05], [0.05, d, 0.05], rim);
      for (let i = 0; i < 5; i++) { // Pflanzen und Steine, zur Rückseite hin
        const a = x0 + 0.25 + (i + hash(i, 2, seed) * 0.5) * (w - 0.5) / 5, c = y0 + 0.14 + hash(i, 3, seed) * 0.12, tall = 2 + Math.floor(hash(i, 4, seed) * 4);
        b.addBall(...f.at([a + 0.16, c + 0.04, z0 + 0.03]), 0.08, RAMP.stone, 0.34);
        for (let j = 0; j < tall; j++) b.addBall(...f.at([a + (j % 2 ? 0.025 : -0.025), c, z0 + 0.05 + j * 0.1]), 0.05, sea && i % 2 ? RAMP.tile : RAMP.leaf, 0.4);
      }
    });
    p.lights.push([x0 + w / 2, y0 + d + 0.35, 2]);
    const all = Object.keys(FISH).filter((k) => !!FISH[k].sea === sea), tank = { title: sea ? 'Meeresaquarium' : 'Süßwasseraquarium', sub: all.some((k) => by[k]) ? '' : 'Hier ist noch Platz' };
    p.cards.push({ ...tank, at: () => f.at([x0 + w / 2, y0 + d, 0]), wide: 18, high: 20, back: true });
    all.forEach((k, i) => {
      if (!by[k]) return;
      const [rows, colors] = FISHES[k], low = k === 'plaice', half = rows[0].length / 32 + 0.06, span = w / 2 - half, pace = (low ? 0.12 : 0.22 + hash(i, 5, seed) * 0.2) * (k === 'pike' ? 0.6 : 1);
      let spot = f.at([x0 + w / 2, y0 + d / 2, z0]);
      p.moves.push((g, { time, calm }) => {
        const t = (calm ? 0 : time) * pace + i * 1.9, dir = f.dir([Math.cos(t), 0, 0]);
        spot = f.at([x0 + w / 2 + Math.sin(t) * span, y0 + 0.16 + (i * 0.37 % 1) * (d - 0.34), low ? z0 + 0.02 : z0 + 0.1 + i / all.length * 0.5 + Math.sin(t * 2.3 + i) * 0.03]);
        sprite(g, spot, rows, colors, g.sideways(...dir) > 0);
      });
      p.cards.push({ ...card(k, FISH[k].name), at: () => spot, wide: rows[0].length / 2, high: rows.length });
    });
  }

  // Pult für die Leitung, Bänke, Stellen für Besucher
  p.solid(R - 1.2, -0.72, 0.75, 0.3, 0.46, (U, V, out) => set(out, RAMP.umber, U % 6 === 0 ? 0.18 : 0.34), [RAMP.bark, 0.5]);
  p.put((b) => box(b, f, [R - 1, -0.68, 0.46], [0.3, 0.2, 0.03], [RAMP.white, 0.5]));
  p.spot(R - 0.83, -0.95, [0, 1], { host: true });
  for (const x of [L + 0.7, L + 1.5]) p.stool(x, -0.55, [0, -1]);
  for (const [x, y] of [[-1.7, 1.5], [1.7, 1.5], [-0.62, 2.7], [0.62, 2.6], [-1.7, 2.7]]) p.spot(x, B + y, [0, -1]);
  p.lights.push([0, B + 3, 3.4]);
}
