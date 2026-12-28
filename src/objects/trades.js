// Handwerk und Handel im Dorf: Schmiede, Bäckerei, Laden, Rathaus.
import { RAMP } from '../palette.js';
import { windowLit, WIND_DIR } from '../env.js';
import { hash } from '../noise.js';
import { arched, awning, boards, box, DIRS, disc, door, frame, hall, masonry, pane, quad, round, shingles, smoke, spire } from '../kit.js';
import { hypot } from '../exact.js';

const lit = (hour) => hour > 17.6 || hour < 5.6;
const set = (out, ramp, amb) => { out.ramp = ramp; out.amb = amb; };
const plaster = (seed) => (U, V, out) => set(out, RAMP.plaster, 0.43 + (hash(U >> 1, V >> 1, seed) - 0.5) * 0.08);

/** Gemeinsame Angaben: Grundfläche w × d, Tür an der Stelle [dx, dy] der eigenen Koordinaten. */
function place(x, y, w, d, front, at, h, type) {
  const f = frame(x, y, DIRS[front]), across = DIRS[front][0] !== 0;
  return [f, { x, y, w: across ? d : w, d: across ? w : d, door: f.at([...at, 0]).slice(0, 2), out: DIRS[front], r: hypot(w, d) / 2 + 0.5, h, kind: 'house', type }];
}
/** Schild an einem Arm über der Tür, von beiden Seiten lesbar. */
function sign(b, f, [x, y, z], rows, colors) {
  box(b, f, [x - 0.03, y, z + 0.62], [0.06, 0.8, 0.06], [RAMP.bark, 0.2]);
  for (const k of [1, -1]) quad(b, f, [x + k * 0.03, y + 0.14, z], [0, 0.6, 0], [0, 0, 0.6], [k, 0, 0], (u, v, out) => {
    const c = rows[rows.length - 1 - Math.floor(v * rows.length)][Math.floor(u * rows[0].length)];
    if (c === '.') return false;
    set(out, ...colors[c]);
  }, [rows[0].length, rows.length]);
}
const PRETZEL = ['.xx...xx.', 'x..x.x..x', 'x...x...x', 'x..x.x..x', '.xx...xx.', '..xxxxx..'];
const BASKET = ['..xxxxx..', '.x.....x.', 'yyyyyyyyy', '.yxyxyxy.', '.yyyyyyy.', '..yyyyy..'];

/** Schmiede: Steinhaus mit offener Esse unter einem Schleppdach. work ist der Platz am Amboss. */
export function smithy({ x = 0, y = 0, front = 'south', seed = 1 } = {}) {
  const w = 5, d = 3.6, hx = -0.95, [f, base] = place(x, y, w, d, front, [hx, d / 2], 4, 'smithy'), stone = masonry(RAMP.stone, 0.28, seed), wood = boards(RAMP.bark, 0.3, seed);
  const flue = [1.65, -1.3, 2.75];
  const busy = (hour) => hour > 6.5 && hour < 19;
  return {
    ...base,
    open: true, hall: { x: hx, y: 0, w: 3.1, d },
    work: { way: [[hx, 2.9], [2.1, 2.6], [2.12, 0.2], [1.45, 0.12]].map((p) => f.at([...p, 0]).slice(0, 2)), face: DIRS[front] },
    build(b) {
      hall(b, f, {
        x: hx, w: 3.1, d, h: 1.7, rise: 1.35, roof: shingles(RAMP.slate, seed),
        wall(side, U, V, out, W) {
          const a = Math.abs(U + 0.5 - W / 2);
          if (side === 'front' && door(a, U, V, out, 5, 23, RAMP.bark)) return;
          if (side !== 'right' && pane(U, V, side === 'front' ? 9 : W / 2, side === 'front' ? 12 : 13, 4, 11, out, 0.25)) return;
          if (V > 33) return wood(U, V, out);
          stone(U, V, out);
        },
      });
      this.porch(b);
    },
    /** Schleppdach auf Pfosten mit Esse und Amboss; bleibt auch stehen, wenn man in der Stube ist. */
    porch(b) {
      const roof = shingles(RAMP.slate, seed + 1), e2 = [2.05, 0, -0.45], n = [0.214, 0, 0.977];
      quad(b, f, [0.6, -1.9, 1.85], [0, 3.85, 0], e2, n, (u, v, out) => roof(Math.floor(u * 61), Math.floor(v * 42) + 2, out), [61, 42]);
      quad(b, f, [0.6, -1.9, 1.8], [0, 3.85, 0], e2, n.map((v) => -v), [RAMP.bark, 0.12]);
      quad(b, f, [2.65, -1.9, 1.4], [0, 3.85, 0], [0, 0, -0.1], [1, 0, 0], [RAMP.bark, 0.26]);
      quad(b, f, [0.6, 1.95, 1.85], e2, [0, 0, -0.13], [0, 1, 0], [RAMP.bark, 0.3]);
      quad(b, f, [0.6, -1.9, 1.85], e2, [0, 0, -0.13], [0, -1, 0], [RAMP.bark, 0.3]);
      for (const py of [-1.75, 1.65]) box(b, f, [2.4, py, 0], [0.13, 0.13, 1.4], [RAMP.bark, 0.26]);
      box(b, f, [0.62, -1.76, 0], [1.9, 0.12, 1.15], wood); // Rückwand
      quad(b, f, [0.6, -1.8, 0.014], [2, 0, 0], [0, 3.6, 0], [0, 0, 1], (u, v, out) => set(out, RAMP.soil, 0.2 + hash(Math.floor(u * 16), Math.floor(v * 29), seed) * 0.12), [32, 58]);
      // Esse mit Glut, Rauchfang darüber
      box(b, f, [1, -1.6, 0], [1.3, 0.95, 0.62], stone, (u, v, out) => {
        const X = Math.floor(u * 20), Y = Math.floor(v * 15);
        if (X < 3 || X > 16 || Y < 3 || Y > 12) return set(out, RAMP.stone, 0.34);
        set(out, RAMP.glow, 0.15 + hash(X, Y, seed) * 0.6);
      });
      for (const px of [1.02, 2.14]) box(b, f, [px, -1.58, 0.62], [0.14, 0.6, 0.6], stone);
      box(b, f, [1, -1.62, 1.2], [1.3, 0.75, 0.3], stone);
      box(b, f, [1.35, -1.6, 1.5], [0.6, 0.6, 1.2], stone, [RAMP.slate, 0.1]);
      // Amboss, Wassereimer, Werkzeug
      round(b, f, [1.45, 0.72], 0, 0.3, () => 0.2, (a, z, out) => set(out, RAMP.bark, 0.2 + hash(Math.floor(a * 14), 2, seed) * 0.14), { sides: 8, cap: [RAMP.bark, 0.36] });
      box(b, f, [1.35, 0.65, 0.3], [0.2, 0.14, 0.1], [RAMP.slate, 0.2]);
      box(b, f, [1.18, 0.61, 0.4], [0.54, 0.22, 0.12], [RAMP.slate, 0.3], [RAMP.slate, 0.6]);
      round(b, f, [2.15, -0.35], 0, 0.36, () => 0.17, (a, z, out) => set(out, RAMP.bark, z > 0.1 && z < 0.18 ? 0.1 : 0.3), { sides: 8, cap: [RAMP.water, 0.3] });
      for (const [i, len] of [0.5, 0.42, 0.55].entries()) box(b, f, [0.62, 0.1 + i * 0.35, 1.15 - len], [0.05, 0.06, len], [RAMP.bark, 0.36]), box(b, f, [0.61, 0.03 + i * 0.35, 1.1 - len], [0.08, 0.2, 0.12], [RAMP.slate, 0.3]);
    },
    lamps: ({ hour }) => [
      ...(lit(hour) && busy(hour) ? [{ p: f.at([1.65, -0.3, 0.7]), n: f.dir([0, 0.6, 0.8]), r: 3.4 }] : []),
      ...(windowLit(0.25, hour) ? [{ p: f.at([-2, d / 2 + 0.4, 0.5]), n: f.dir([0, 1, 0]), r: 1.5 }] : []),
    ],
    live(g, env) {
      if (!busy(env.hour)) return;
      smoke(g, f.at(flue), env, seed);
      if (env.calm || env.sky.rain > 0.3) return;
      const beat = env.time * 0.8 % 1; // Funken springen vom Amboss
      for (let i = 0; i < 6; i++) {
        const k = Math.floor(env.time * 0.8), s = hash(i, k, seed) - 0.5, t = beat * 1.6;
        if (t < 0.7) g.ball(...f.at([1.45 + s * 1.4 * t, 0.72 + (hash(k, i, seed) - 0.3) * t, 0.55 + t * 1.3 - t * t * 2.6]), 0.035, RAMP.glow, 0.7);
      }
    },
  };
}

/** Bäckerei mit gemauertem Backofen an der Seite. */
export function bakery({ x = 0, y = 0, front = 'south', seed = 1 } = {}) {
  const w = 5, d = 3.8, hx = -0.7, [f, base] = place(x, y, w, d, front, [hx, d / 2], 5, 'bakery'), wall = plaster(seed), stone = masonry(RAMP.stone, 0.26, seed), brick = masonry(RAMP.tile, 0.26, seed);
  const loaves = (px, v) => (v > 1 && v < 5 && (px + 40) % 6 < 4 ? [RAMP.straw, v === 4 ? 0.5 : 0.3] : v === 1 ? [RAMP.bark, 0.3] : null);
  return {
    ...base,
    hall: { x: hx, y: 0, w: 3.6, d },
    build(b) {
      hall(b, f, {
        x: hx, w: 3.6, d, h: 1.65, rise: 1.75, roof: shingles(RAMP.tile, seed),
        wall(side, U, V, out, W) {
          const c = W / 2, a = Math.abs(U + 0.5 - c);
          if (V < 5) return stone(U, V, out);
          if (side === 'front') {
            if (door(a, U, V, out, 4, 24, RAMP.bark)) return;
            for (const m of [c - 18, c + 18]) if (pane(U, V, m, 9, 7, 15, out, 0.12, loaves)) return;
            if (pane(U, V, c, 40, 4, 11, out, 0.5)) return;
          } else if (side !== 'right' && [0.28, 0.72].some((t) => pane(U, V, Math.round(W * t), 11, 4, 12, out, 0.4 + t * 0.3))) return;
          if (V === 31 || V === 32 || U < 2 || U >= W - 2 || (V > 32 && a > 9 && a < 11)) return set(out, RAMP.bark, 0.14);
          wall(U, V, out);
        },
      });
      awning(b, f, [hx, d / 2, 1.5], 3.3, 0.5, RAMP.yellow);
      sign(b, f, [hx + 0.55, d / 2, 1.75], PRETZEL, { x: [RAMP.bark, 0.46] });
      // Backofen: Kuppel mit Feuerloch nach vorn
      const oven = [1.55, 0.1], top = 1.15, bulge = (z) => 0.86 * Math.sqrt(Math.max(0.05, 1 - (Math.max(0, z - 0.35) / 0.86) ** 2));
      round(b, f, oven, 0, top, bulge, (a, z, out) => {
        const u = ((a + 0.5) % 1 - 0.5) * 5.4 * 16, V = Math.floor(z * 19.6), hole = hypot(u, Math.max(0, V - 12));
        if (V > 5 && hole < 6) { set(out, V < 10 ? RAMP.glow : RAMP.bark, V < 10 ? 0.2 + hash(Math.floor(u), V, seed) * 0.5 : 0.04); return; }
        if (V > 4 && hole < 8) return set(out, RAMP.stone, 0.4);
        brick(Math.floor(a * 88), V, out);
      }, { sides: 14, step: 0.14, cap: [RAMP.tile, 0.3] });
      box(b, f, [1.3, -0.35, 0.9], [0.46, 0.46, 1.5], brick, [RAMP.bark, 0.1]);
      for (let i = 0; i < 5; i++) box(b, f, [1.1 + (i % 3) * 0.24, 1.35 + (i > 2 ? 0.03 : 0), i > 2 ? 0.2 : 0], [0.2, 0.42, 0.18], [RAMP.bark, 0.24 + (i % 2) * 0.08]); // Brennholz
    },
    lamps: ({ hour }) => [
      ...(lit(hour) && (hour < 6 && hour > 3.5 || hour > 12 && hour < 21) ? [{ p: f.at([1.55, 1.3, 0.5]), n: f.dir([0, 1, 0]), r: 2.4 }] : []),
      ...(windowLit(0.12, hour) ? [-1.1, 1.1].map((k) => ({ p: f.at([hx + k, d / 2 + 0.45, 0.5]), n: f.dir([0, 1, 0]), r: 1.8 })) : []),
    ],
    live(g, env) { if (env.hour > 3.5 && env.hour < 15) smoke(g, f.at([1.53, -0.12, 2.45]), env, seed); }, // gebacken wird früh
  };
}

/** Laden mit Schaufenstern, Markise und Kisten vor der Tür. */
export function shop({ x = 0, y = 0, front = 'south', seed = 1 } = {}) {
  const w = 4.2, d = 4, hd = 3.5, hy = -0.25, fy = hy + hd / 2, [f, base] = place(x, y, w, d, front, [0, fy], 5, 'shop');
  const wood = boards(RAMP.paint, 0.34, seed), shelf = [RAMP.tile, RAMP.yellow, RAMP.leaf, RAMP.blossom, RAMP.straw];
  const wares = (px, v) => { const k = (px + 40) >> 2, low = v < 9; return (v === 1 || v === 9) ? [RAMP.bark, 0.3] : (low ? v < 5 : v < 13) && (px + 40) % 4 < 3 ? [shelf[Math.floor(hash(k, low ? 1 : 2, seed) * 5)], 0.34] : null; };
  return {
    ...base,
    hall: { x: 0, y: hy, w: 4, d: hd },
    build(b) {
      hall(b, f, {
        y: hy, w: 4, d: hd, h: 1.8, rise: 1.6, roof: shingles(RAMP.tile, seed),
        wall(side, U, V, out, W) {
          const c = W / 2, a = Math.abs(U + 0.5 - c);
          if (V < 4) return set(out, RAMP.stone, 0.24 + hash(U >> 3, 1, seed) * 0.1);
          if (U < 2 || U >= W - 2 || V === 34) return set(out, RAMP.white, 0.38);
          if (side === 'front') {
            if (door(a, U, V, out, 5, 25)) return;
            for (const m of [c - 19, c + 19]) if (pane(U, V, m, 7, 9, 18, out, 0.2, wares)) return;
            if (pane(U, V, c, 42, 5, 12, out, 0.6)) return;
          } else if ([0.27, 0.73].some((t) => pane(U, V, Math.round(W * t), 12, 5, 13, out, 0.3 + t * 0.5))) return;
          wood(U, V, out);
        },
      });
      awning(b, f, [0, fy, 1.72], 3.8, 0.75, RAMP.tile);
      sign(b, f, [0.5, fy, 1.9], BASKET, { x: [RAMP.bark, 0.3], y: [RAMP.straw, 0.4] });
      for (const [i, px] of [-1.65, -1, 0.65, 1.3].entries()) {
        const good = shelf[Math.floor(hash(i, 7, seed) * 5)];
        box(b, f, [px - 0.12, fy + 0.04, 0], [0.55, 0.4, 0.26], (U, V, out) => set(out, RAMP.bark, V === 2 || U % 8 === 0 ? 0.16 : 0.36), [RAMP.bark, 0.14]);
        for (let k = 0; k < 6; k++) b.addBall(...f.at([px + (k % 3) * 0.16, fy + 0.15 + (k > 2 ? 0.17 : 0), 0.29]), 0.08, good, 0.4);
      }
    },
    lamps: ({ hour }) => (windowLit(0.2, hour) ? [-1.2, 1.2].map((k) => ({ p: f.at([k, fy + 0.5, 0.5]), n: f.dir([0, 1, 0]), r: 2.1 })) : []),
  };
}

/** Rathaus: steinerne Bögen unten, Saal oben, Glockentürmchen mit Fahne auf dem First. */
export function townhall({ x = 0, y = 0, front = 'south', seed = 1 } = {}) {
  const w = 5, d = 4.6, [f, base] = place(x, y, w, d, front, [0, d / 2], 8.4, 'townhall'), stone = masonry(RAMP.stone, 0.33, seed), wall = plaster(seed), ty = 0.9, mast = [0, ty, 7.6];
  let cloth;
  return {
    ...base,
    build(b) {
      hall(b, f, {
        w, d, h: 3, rise: 1.8, roof: shingles(RAMP.tile, seed),
        wall(side, U, V, out, W) {
          const c = W / 2, a = Math.abs(U + 0.5 - c), bay = W / 3, i = Math.floor(U / bay), m = U % bay, mid = Math.floor(bay / 2);
          if (V < 31) { // Bögen
            const q = Math.abs(m + 0.5 - bay / 2), r = hypot(q, Math.max(0, V - 17));
            if (V > 2 && r < 8.5) {
              if (side === 'front' && i === 1) return set(out, RAMP.bark, q < 0.8 ? 0.06 : U % 3 ? 0.24 : 0.14); // Portal
              if (r > 7) return set(out, RAMP.stone, 0.14);
              set(out, RAMP.glass, Math.floor(m) % 5 === 0 || V === 14 ? 0.05 : 0.16); out.on = 0.3 + 0.2 * hash(i, side.length, seed); out.glow = 0.45; return;
            }
            if (r >= 8.5 && r < 10 && V > 2) return set(out, RAMP.stone, (U + V) % 4 ? 0.46 : 0.34);
            return stone(U, V, out);
          }
          if (V < 33 || V === 58) return set(out, RAMP.stone, 0.44);
          if (V < 58) {
            if (arched(Math.floor(m), V, mid, 37, 3.6, 16, out, 0.02 + 0.07 * hash(i, 3, seed))) return;
            if (U < 3 || U >= W - 3) return stone(U, V, out);
          } else if (side === 'front' || side === 'back') {
            const v = V - 63; // Wappen
            if (v >= 0 && v < 14 && a < Math.min(6, 1.5 + v * 0.8)) {
              if (a > Math.min(6, 1.5 + v * 0.8) - 1.2 || v > 12) return set(out, RAMP.white, 0.46);
              return set(out, (U < c) === (v > 6) ? RAMP.paint : RAMP.yellow, 0.36);
            }
          }
          wall(U, V, out);
        },
      });
      box(b, f, [-0.45, ty - 0.45, 4.1], [0.9, 0.9, 1.65], (U, V, out) => {
        if (V > 14 && V < 29 && Math.abs(U + 0.5 - 7.2) < 4) return set(out, V > 18 && V < 25 && Math.abs(U + 0.5 - 7.2) < 2.4 ? RAMP.yellow : RAMP.bark, V > 18 && V < 25 && Math.abs(U + 0.5 - 7.2) < 2.4 ? 0.34 : 0.05); // Glocke
        set(out, RAMP.white, U % 4 === 0 ? 0.28 : 0.38);
      }, [RAMP.bark, 0.2]);
      spire(b, f, [0, ty, 5.75], 1.15, 1.25, shingles(RAMP.slate, seed + 2));
      box(b, f, [-0.035, ty - 0.035, 6.9], [0.07, 0.07, 1.25], [RAMP.bark, 0.3]);
      box(b, f, [-1, d / 2, 0], [2, 0.42, 0.1], [RAMP.stone, 0.3]);
      box(b, f, [-0.8, d / 2, 0.1], [1.6, 0.22, 0.1], [RAMP.stone, 0.34]);
      cloth = b.image((u, v, out) => { const pale = v > 0.34 && v < 0.67; if (u > 0.82 && Math.abs(v - 0.5) < (u - 0.82) * 1.6) return false; set(out, pale ? RAMP.white : RAMP.tile, pale ? 0.46 : 0.34); }, [16, 9]);
    },
    lamps: ({ hour }) => (lit(hour) ? [-1, 1].map((k) => ({ p: f.at([k * 1.2, d / 2 + 0.5, 0.8]), n: f.dir([0, 1, 0]), r: 2.6 })) : []),
    live(g, { time, wind, calm }) { // die Fahne zeigt den Wind
      const o = f.at(mast), sway = calm ? 0 : Math.sin(time * (3 + wind * 4)) * 0.16, dx = WIND_DIR[0] - WIND_DIR[1] * sway, dy = WIND_DIR[1] + WIND_DIR[0] * sway, sag = -0.5 + Math.min(0.5, wind * 0.8);
      for (const k of [1, -1]) g.quad(o, [dx * 0.95, dy * 0.95, sag], [0, 0, 0.5], [-dy * k, dx * k, 0], cloth);
    },
  };
}
