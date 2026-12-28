// Dorfmitte: Kirche, Marktplatz, Brunnen und Marktstände.
import { RAMP } from '../palette.js';
import { windowLit } from '../env.js';
import { hash } from '../noise.js';
import { arched, box, DIRS, disc, frame, hall, masonry, quad, round, shingles, spire } from '../kit.js';
import { atan2, hypot } from '../exact.js';

const lit = (hour) => hour > 17.6 || hour < 5.6;

/** Kirche mit Turm über dem Eingang. x, y ist die Mitte der Grundfläche. */
export function church({ x = 0, y = 0, front = 'south', seed = 1 } = {}) {
  const w = 3.6, d = 7, nave = 5, t = 2.1, tall = 4.9, f = frame(x, y, DIRS[front]), n0 = -d / 2 + nave / 2, ty = d / 2 - t / 2;
  const stone = masonry(RAMP.stone, 0.3, seed), plaster = (U, V, out) => { out.ramp = RAMP.plaster; out.amb = 0.44 + (hash(U >> 1, V >> 1, seed) - 0.5) * 0.08; };
  const door = f.at([0, d / 2, 0]), across = DIRS[front][0] !== 0;
  return {
    x, y, w: across ? d : w, d: across ? w : d, door: door.slice(0, 2), out: DIRS[front], r: 4.4, h: 9.6, kind: 'house', type: 'church',
    build(b) {
      hall(b, f, {
        y: n0, w, d: nave, h: 2.5, rise: 1.9, roof: shingles(RAMP.slate, seed),
        wall(side, U, V, out, W) {
          if (V < 6) return stone(U, V, out);
          if (side === 'left' || side === 'right') {
            const bay = W / 4, m = U % bay;
            if (m < 2 || m >= bay - 2) { stone(U, V, out); return; } // Strebepfeiler
            if (arched(m, V, bay / 2, 14, 4, 22, out, hash(Math.floor(U / bay), seed) * 0.5)) return;
          } else if (side === 'back' && arched(U, V, W / 2, 18, 7, 30, out)) return;
          plaster(U, V, out);
        },
      });
      box(b, f, [-t / 2, ty - t / 2, 0], [t, t, tall], (U, V, out, side) => {
        const W = t * PXW, c = W / 2, a = Math.abs(U + 0.5 - c), top = V - (tall * 19.6 - 25);
        if (V < 6 || U < 2 || U >= W - 2) return stone(U, V, out);
        if (side === 'front' && V < 26 && hypot(a, Math.max(0, V - 18)) < 7) { // Portal
          const inner = hypot(a, Math.max(0, V - 18)) < 5.5;
          out.ramp = inner ? RAMP.bark : RAMP.stone; out.amb = inner ? (a < 1 ? 0.05 : U % 2 ? 0.26 : 0.18) : 0.4;
          return;
        }
        if (arched(U, V, c, tall * 19.6 - 26, 4, 18, out, 0.1)) { if (top % 3 === 0) { out.ramp = RAMP.bark; out.amb = 0.2; out.on = -1; } return; } // Schallöffnung
        const r = hypot(U + 0.5 - c, V - 54);
        if (r < 5.5 && side !== 'back') { // Turmuhr
          const m = Math.floor(c), hand = (U === m && V >= 54 && V < 58) || (V === 54 && U >= m && U < m + 3);
          out.ramp = r > 4.4 || hand ? RAMP.slate : RAMP.white; out.amb = r > 4.4 ? 0.2 : hand ? 0.1 : 0.5;
          return;
        }
        if (V === 44 || V === 68) { out.ramp = RAMP.stone; out.amb = 0.42; return; }
        plaster(U, V, out);
      }, [RAMP.stone, 0.3]);
      spire(b, f, [0, ty, tall], t + 0.36, 3.5, shingles(RAMP.slate, seed + 1));
      box(b, f, [-0.04, ty - 0.04, tall + 3.4], [0.08, 0.08, 0.7], [RAMP.yellow, 0.45]); // Kreuz
      box(b, f, [-0.2, ty - 0.04, tall + 3.8], [0.4, 0.08, 0.09], [RAMP.yellow, 0.45]);
      box(b, f, [-0.6, d / 2, 0], [1.2, 0.35, 0.12], [RAMP.stone, 0.26]);
    },
    lamps({ hour }) {
      if (!lit(hour)) return [];
      return [{ p: f.at([0, d / 2 + 0.4, 0.9]), n: f.dir([0, 1, 0]), r: 2.8 }, ...[-1, 1].flatMap((k) => [-1.4, 1.2].map((v) => ({ p: f.at([k * (w / 2 + 0.5), n0 + v, 0.5]), n: f.dir([k, 0, 0]), r: 1.7 })))];
    },
  };
}
const PXW = 16;

/** Gepflasterter Platz mit Radius r. */
export function plaza({ x = 0, y = 0, r = 3.7 } = {}) {
  return {
    x, y, r, h: 0.2, kind: 'plaza',
    build(b) {
      quad(b, frame(x, y), [-r, -r, 0.012], [2 * r, 0, 0], [0, 2 * r, 0], [0, 0, 1], (u, v, out) => {
        const px = (u - 0.5) * 2 * r, py = (v - 0.5) * 2 * r, q = hypot(px, py), a = atan2(py, px) / 6.2832 + 0.5;
        if (q > r - 0.1 - hash(Math.floor(a * 60), 3) * 0.22) return false;
        const ring = Math.floor(q / 0.26), stones = Math.max(5, Math.round(ring * 5.2)), s = (a * stones + (ring % 2) * 0.5) % 1, k = Math.floor(a * stones + (ring % 2) * 0.5) % stones;
        const joint = q / 0.26 - ring < 0.2 || s * 6.28 * q / stones < 0.055, tone = hash(k, ring, 5);
        out.ramp = tone > 0.62 ? RAMP.path : RAMP.stone;
        out.amb = joint ? 0.12 : (tone > 0.62 ? 0.2 : 0.28) + hash(k, ring, 8) * 0.12;
      }, [2 * r * 16, 2 * r * 16]);
    },
  };
}

/** Brunnen mit Schindeldach. */
export function well({ x = 0, y = 0 } = {}) {
  const f = frame(x, y), wall = masonry(RAMP.stone, 0.32, 4);
  return {
    x, y, r: 1.2, h: 2.2, kind: 'well',
    build(b) {
      round(b, f, [0, 0], 0, 0.55, () => 0.62, (a, z, out) => wall(Math.floor(a * 64), Math.floor(z * 19.6), out), { sides: 12, step: 0.6 });
      disc(b, f, [0, 0, 0.56], 0.46, [RAMP.water, 0.16]);
      for (const s of [-1, 1]) box(b, f, [s * 0.6 - 0.05, -0.05, 0.3], [0.1, 0.1, 1.25], [RAMP.bark, 0.26]);
      box(b, f, [-0.6, -0.04, 1.2], [1.2, 0.08, 0.08], [RAMP.bark, 0.3]);
      box(b, f, [-0.1, -0.1, 0.8], [0.2, 0.2, 0.2], [RAMP.bark, 0.36]);
      hall(b, f, { z: 1.45, w: 1.0, d: 1.35, h: 0.04, rise: 0.42, eave: 0.12, wall: boards0, roof: shingles(RAMP.tile, 5) });
      box(b, f, [0.62, -0.1, 0.95], [0.2, 0.2, 0.24], (U, V, c) => { c.ramp = RAMP.yellow; c.amb = 0.25; c.on = 0; c.glow = 0.85; }, [RAMP.bark, 0.12]); // Laterne
    },
    lamps: ({ hour }) => (lit(hour) ? [{ p: [x, y, 1.1], n: [0, 0, 1], r: 4.2 }] : []),
  };
}
const boards0 = (side, U, V, out) => { out.ramp = RAMP.bark; out.amb = 0.24; };

/** Tisch mit zwei Bänken vor dem Gasthaus; out zeigt vom Haus weg. */
export function table({ x = 0, y = 0, out: o = [0, 1] } = {}) {
  const f = frame(x, y, o), plank = (U, V, c) => { c.ramp = RAMP.bark; c.amb = U % 5 === 0 ? 0.18 : 0.34; };
  return {
    x, y, out: o, r: 1.2, h: 0.8, kind: 'table',
    build(b) {
      for (const t of [-0.45, 0.45]) box(b, f, [-0.65, t - 0.09, 0], [1.3, 0.18, 0.2], plank, [RAMP.bark, 0.36]);
      for (const s of [-0.5, 0.42]) box(b, f, [s, -0.12, 0], [0.08, 0.24, 0.36], [RAMP.bark, 0.2]);
      box(b, f, [-0.62, -0.2, 0.36], [1.24, 0.4, 0.05], plank, [RAMP.bark, 0.44]);
      for (const [s, t] of [[-0.4, 0.08], [-0.2, -0.1], [0.3, 0.1], [0.42, -0.08]]) box(b, f, [s, t, 0.41], [0.07, 0.07, 0.09], [RAMP.yellow, 0.36], [RAMP.white, 0.5]); // Krüge
      box(b, f, [0, -0.04, 0.41], [0.08, 0.08, 0.14], (U, V, c) => { c.ramp = RAMP.yellow; c.amb = 0.3; c.on = 0.02; c.glow = 0.9; });
    },
    lamps: ({ hour }) => (windowLit(0.02, hour) ? [{ p: f.at([0, 0, 0.6]), n: [0, 0, 1], r: 2.2 }] : []),
  };
}

/** Marktstand mit gestreiftem Tuch und Auslage. */
export function stall({ x = 0, y = 0, out: o = [0, 1], cloth = 'tile', seed = 1 } = {}) {
  const f = frame(x, y, o), goods = [RAMP.tile, RAMP.yellow, RAMP.leaf, RAMP.blossom, RAMP.straw];
  return {
    x, y, r: 1.2, h: 1.7, kind: 'stall',
    build(b) {
      box(b, f, [-0.75, -0.1, 0], [1.5, 0.5, 0.42], (U, V, c) => { c.ramp = RAMP.bark; c.amb = U % 4 === 0 ? 0.16 : 0.32; }, [RAMP.bark, 0.36]);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) {
        const p = f.at([-0.6 + i * 0.22 + k * 0.09, 0.05 + j * 0.18, 0.47 + k * 0.04]);
        b.addBall(...p, 0.075, goods[Math.floor(hash(i >> 1, j, seed) * goods.length)], 0.38);
      }
      for (const [px, py, h] of [[-0.75, 0.42, 1.05], [0.69, 0.42, 1.05], [-0.75, -0.6, 1.4], [0.69, -0.6, 1.4]]) box(b, f, [px, py, 0], [0.06, 0.06, h], [RAMP.bark, 0.26]);
      const e2 = [0, 1.4, -0.42], n = [0, 0.29, 0.957], stripes = (u, v, c) => {
        const white = Math.floor(u * 7) % 2;
        if (v > 0.9 && Math.abs((u * 7) % 1 - 0.5) > 0.36) return false; // Zackenkante
        c.ramp = white ? RAMP.white : RAMP[cloth]; c.amb = white ? 0.42 : 0.3;
      };
      quad(b, f, [-0.9, -0.72, 1.48], [1.8, 0, 0], e2, n, stripes, [29, 24]);
      quad(b, f, [-0.9, -0.72, 1.46], [1.8, 0, 0], e2, n.map((v) => -v), [RAMP.bark, 0.14]);
    },
  };
}
