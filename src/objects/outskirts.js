// Außerhalb des Dorfs: Wassermühle, Blockhaus, Gewächshaus, Burgruine.
import { RAMP } from '../palette.js';
import { windowLit } from '../env.js';
import { hash } from '../noise.js';
import { boards, box, DIRS, door, frame, hall, masonry, pane, quad, round, shingles, smoke, thatch } from '../kit.js';
import { cos, hypot, sin } from '../exact.js';

const lit = (hour) => hour > 17.6 || hour < 5.6;
const set = (out, ramp, amb) => { out.ramp = ramp; out.amb = amb; };

export const WHEEL = { r: 1.15, z: 0.6, y: 0.5 }; // Mühlrad: Radius, Achshöhe, Abstand zur Rückwand

/** Wassermühle. Die Rückwand steht am Ufer, das Rad dahinter im Fluss; flow ist die Fließrichtung. */
export function watermill({ x = 0, y = 0, front = 'south', flow = [1, 0], seed = 1 } = {}) {
  const w = 3.8, d = 3.2, f = frame(x, y, DIRS[front]), across = DIRS[front][0] !== 0, stone = masonry(RAMP.stone, 0.28, seed), wood = boards(RAMP.timber, 0.3, seed);
  const side = f.dir([1, 0, 0]), spin = side[0] * flow[0] + side[1] * flow[1] > 0 ? 1 : -1, hub = [0, -d / 2 - WHEEL.y, WHEEL.z];
  let rim, plank;
  return {
    x, y, w: across ? d : w, d: across ? w : d, door: f.at([0, d / 2, 0]).slice(0, 2), out: DIRS[front], r: 3.6, h: 4.6, low: 0.6, kind: 'house', type: 'watermill', open: true,
    build(b) {
      hall(b, f, {
        w, d, h: 2.1, rise: 1.6, eave: 0.2, roof: thatch(seed),
        wall(side, U, V, out, W) {
          const c = W / 2;
          if (side === 'front' && door(Math.abs(U + 0.5 - c), U, V, out, 5, 23, RAMP.bark)) return;
          if (side === 'front' ? [c - 19, c + 19].some((m) => pane(U, V, m, 12, 4, 11, out, 0.35)) : side !== 'back' && pane(U, V, Math.round(c), 12, 4, 11, out, 0.55)) return;
          if ((side === 'front' || side === 'back') && pane(U, V, Math.round(c), 40, 4, 11, out, 0.7)) return;
          if (V < 26) return stone(U, V, out);
          if (V < 28) return set(out, RAMP.bark, 0.16);
          wood(U, V, out);
        },
      });
      // Fundament bis ins Wasser und Achse mit Lagerbock
      quad(b, f, [-w / 2, -d / 2 - 0.01, -0.5], [w, 0, 0], [0, 0, 0.5], [0, -1, 0], (u, v, out) => stone(Math.floor(u * 61), Math.floor(v * 10), out), [61, 10]);
      box(b, f, [-0.09, hub[1] - 0.45, hub[2] - 0.09], [0.18, 0.95, 0.18], [RAMP.bark, 0.2]);
      box(b, f, [-0.08, hub[1] - 0.52, -0.6], [0.16, 0.14, 1.15], [RAMP.bark, 0.26]);
      for (let i = 0; i < 3; i++) box(b, f, [1.05 + (i % 2) * 0.12, d / 2 + 0.05, i * 0.17], [0.5, 0.3, 0.17], [RAMP.white, 0.3 + (i % 2) * 0.05]); // Mehlsäcke
      rim = b.image((u, v, out) => {
        const px = u - 0.5, py = v - 0.5, q = hypot(px, py) * 2;
        if (q > 1) return false;
        const spoke = [0, 1, 2, 3].some((i) => Math.abs(px * cos(i * Math.PI / 4) + py * sin(i * Math.PI / 4)) < 0.032);
        if (q < 0.76 && q > 0.16 && !spoke) return false;
        set(out, RAMP.bark, q > 0.93 || q < 0.16 ? 0.2 : 0.36);
      }, [40, 40]);
      plank = b.image((u, v, out) => set(out, RAMP.bark, v < 0.25 ? 0.42 : 0.28), [8, 5]);
    },
    lamps: ({ hour }) => (lit(hour) ? [{ p: f.at([0.5, d / 2 + 0.35, 0.8]), n: f.dir([0, 1, 0]), r: 2.5 }] : []),
    live(g, { time, calm }) {
      const turn = calm ? 0 : -spin * time * 0.7 % (2 * Math.PI), R = WHEEL.r, ray = (a) => [Math.cos(a), 0, Math.sin(a)];
      const u = ray(turn), v = ray(turn + Math.PI / 2);
      for (const y of [-0.28, 0.28]) {
        const o = f.at([0, 1, 2].map((i) => hub[i] - (u[i] + v[i]) * R + (i === 1 ? y : 0)));
        for (const k of [1, -1]) g.quad(o, f.dir(u.map((c) => c * 2 * R)), f.dir(v.map((c) => c * 2 * R)), f.dir([0, k, 0]), rim);
      }
      for (let i = 0; i < 12; i++) {
        const a = turn + i * Math.PI / 6, q = ray(a), t = ray(a + Math.PI / 2), o = f.at([hub[0] + q[0] * R * 0.74, hub[1] - 0.28, hub[2] + q[2] * R * 0.74]);
        for (const k of [1, -1]) g.quad(o, f.dir([0, 0.56, 0]), f.dir(q.map((c) => c * R * 0.3)), f.dir(t.map((c) => c * k)), plank);
      }
      if (!calm) for (let i = 0; i < 8; i++) { // Spritzwasser, wo die Schaufeln auftauchen
        const t = (time * 1.1 + i / 8) % 1;
        g.ball(...f.at([spin * (0.75 + t * 0.45), hub[1] + (hash(i, 1, seed) - 0.5) * 0.5, -0.3 + Math.sin(t * Math.PI) * 0.22]), 0.05 + 0.03 * (1 - t), RAMP.fall, 0.6);
      }
    },
  };
}

/** Blockhaus im Wald mit Holzstapel und Hackklotz. work ist der Platz am Klotz. */
export function cabin({ x = 0, y = 0, front = 'south', seed = 1 } = {}) {
  const w = 5, d = 3.4, hx = 0.6, f = frame(x, y, DIRS[front]), across = DIRS[front][0] !== 0, stone = masonry(RAMP.stone, 0.28, seed), roof = shingles(RAMP.umber, seed, 5);
  const ends = (U, V, out) => { // Holzstapel von vorn: Stirnseiten der Scheite
    const row = Math.floor(V / 4), s = U + (row % 2) * 2, q = hypot(s % 4 - 1.5, V % 4 - 1.5);
    set(out, RAMP.bark, q > 1.9 ? 0.05 : q > 1 ? 0.3 : 0.44 + hash(s >> 2, row, seed) * 0.12);
  };
  return {
    x, y, w: across ? d : w, d: across ? w : d, door: f.at([hx, d / 2, 0]).slice(0, 2), out: DIRS[front], r: 3.5, h: 4, kind: 'house', type: 'cabin',
    hall: { x: hx, y: 0, w: 3.6, d },
    work: { way: [[hx, 2.7], [-1.2, 2.75], [-2, 1.05]].map((p) => f.at([...p, 0]).slice(0, 2)), face: DIRS[front] },
    build(b) {
      hall(b, f, {
        x: hx, w: 3.6, d, h: 1.45, rise: 1.4, eave: 0.32,
        wall(side, U, V, out, W) {
          const c = W / 2;
          if (side === 'front' && door(Math.abs(U + 0.5 - c), U, V, out, 5, 22, RAMP.bark)) return;
          if (side === 'front' ? [c - 18, c + 18].some((m) => pane(U, V, m, 11, 4, 10, out, 0.45)) : side === 'left' && pane(U, V, Math.round(c), 11, 5, 10, out, 0.6)) return;
          const row = Math.floor(V / 5), v = V % 5, notch = (U < 5 || U >= W - 5) && row % 2 === 0;
          if (notch) { const q = hypot(U < 5 ? U - 2 : U - W + 3, v - 2); return set(out, RAMP.bark, q > 2.4 ? 0.06 : q > 1.2 ? 0.38 : 0.5); } // Balkenköpfe
          set(out, RAMP.bark, v === 0 ? 0.08 : 0.2 + v * 0.045 + (hash(U >> 3, row, seed) - 0.5) * 0.07);
        },
        roof(U, V, out) { roof(U, V, out); if (hash(U >> 2, V >> 2, seed) < 0.16) set(out, RAMP.leaf, 0.3); }, // Moos
      });
      box(b, f, [hx + 1.55, -0.9, 0], [0.55, 0.8, 3.2], stone, [RAMP.stone, 0.12]);
      box(b, f, [-2.45, -1.55, 0], [0.7, 1.9, 0.95], (U, V, out, side) => (side === 'front' || side === 'back' ? set(out, RAMP.bark, V % 4 === 0 ? 0.12 : 0.3) : ends(U, V, out)), [RAMP.bark, 0.34]);
      quad(b, f, [-2.6, -1.7, 1.02], [1.05, 0, 0.2], [0, 2.2, 0], [-0.19, 0, 0.98], (u, v, out) => set(out, RAMP.umber, Math.floor(v * 35) % 5 ? 0.32 : 0.18), [17, 35]);
      for (const py of [-1.62, 0.35]) box(b, f, [-2.55, py, 0], [0.08, 0.08, 1], [RAMP.bark, 0.2]);
      round(b, f, [-2, 1.62], 0, 0.32, () => 0.26, (a, z, out) => set(out, RAMP.bark, 0.18 + hash(Math.floor(a * 18), 1, seed) * 0.14), { sides: 10, cap: [RAMP.bark, 0.52] });
      for (const [px, py] of [[-1.45, 1.75], [-2.4, 2.05], [-1.7, 2.1]]) box(b, f, [px, py, 0], [0.32, 0.13, 0.11], [RAMP.bark, 0.42]);
    },
    lamps: ({ hour }) => (windowLit(0.45, hour) ? [-1.1, 1.1].map((k) => ({ p: f.at([hx + k, d / 2 + 0.4, 0.5]), n: f.dir([0, 1, 0]), r: 1.7 })) : []),
    live(g, env) { smoke(g, f.at([hx + 1.82, -0.5, 3.25]), env, seed); },
  };
}

/** Gewächshaus: weiße Sprossen, hinter dem Glas schimmern die Beete durch. */
export function greenhouse({ x = 0, y = 0, front = 'south', seed = 1 } = {}) {
  const w = 2.8, d = 4.2, h = 1.05, rise = 0.95, f = frame(x, y, DIRS[front]), across = DIRS[front][0] !== 0;
  const pale = (U, V, out) => { const s = (U + V + 60) % 15; set(out, RAMP.glass, s < 2 || s === 4 ? 0.85 : 0.62); out.on = 0.55; out.glow = 0.42; };
  /** Pflanzenreihe: runde Büsche mit Früchten, tall ist die Höhe in Bildpixeln. */
  const plants = (U, V, tall, out) => {
    const i = Math.floor(U / 7), q = hypot(U % 7 - 3, (V - tall * 0.45) * 0.55), size = 2.4 + hash(i, 4, seed) * 1.3;
    if (V > 1 && q > size) return false;
    const fruit = hash(U >> 1, V >> 1, seed + i) < 0.16 && V > 3;
    set(out, fruit ? [RAMP.tile, RAMP.yellow, RAMP.blossom][Math.floor(hash(i >> 1, 8, seed) * 3)] : RAMP.leaf, fruit ? 0.45 : 0.34 + hash(U, V, seed) * 0.3);
    return true;
  };
  return {
    x, y, w: across ? d : w, d: across ? w : d, door: f.at([0, d / 2, 0]).slice(0, 2), out: DIRS[front], r: 2.9, h: 2.4, kind: 'house', type: 'greenhouse',
    build(b) {
      hall(b, f, {
        w, d, h, rise, eave: 0.06,
        wall(side, U, V, out, W) {
          if (V < 4) return set(out, RAMP.stone, 0.28 + hash(U >> 2, 1, seed) * 0.12);
          const a = Math.abs(U + 0.5 - W / 2);
          if (side === 'front' && a < 6 && V < 24 && (a > 5 || V === 23 || V === 13)) return set(out, RAMP.white, 0.5);
          if (U % 11 === 0 || U >= W - 1 || V === 19) return set(out, RAMP.white, 0.42);
          if (!plants(U, V - 4, 11, out)) pale(U, V, out);
        },
        roof(U, V, out) {
          if (U % 11 === 0 || V < 2 || V % 15 === 0) return set(out, RAMP.white, V < 2 ? 0.5 : 0.42);
          if (hash(U >> 2, V >> 2, seed) < 0.1 + V * 0.012) set(out, RAMP.leaf, 0.55); else pale(U, V, out);
        },
      });
    },
    lamps: ({ hour }) => (windowLit(0.55, hour) ? [-1, 1].map((k) => ({ p: f.at([k * 1.7, 0, 0.5]), n: f.dir([k, 0, 0]), r: 2 })) : []),
  };
}

/** Burgruine: bröckelnde Mauern mit Tor, ein halber Turm, innen eine Feuerstelle. Man kann hineingehen. */
export function ruin({ x = 0, y = 0, front = 'south', seed = 1 } = {}) {
  const half = 3.2, f = frame(x, y, DIRS[front]), fire = [0.9, 0.5], tower = [-half + 0.7, -half + 0.7], blocks = [], STEP = 0.4;
  // Mauer aus kurzen Stücken, deren Höhe weich schwankt
  const wave = (s, k) => { const i = Math.floor(s), t = s - i; return hash(i, k, seed) * (1 - t) + hash(i + 1, k, seed) * t; };
  for (const [k, side] of [[0, -1], [0, 1], [1, -1], [1, 1]]) for (let t = -half; t < half - 0.01; t += STEP) {
    const m = t + STEP / 2, gate = k === 0 && side === 1, i = Math.round((t + half) / STEP);
    if (gate && Math.abs(m) < 0.9) continue;
    if (hypot((k ? side * half : m) - tower[0], (k ? m : side * half) - tower[1]) < 1.3) continue;
    let h = 0.25 + wave(i * 0.45, k * 2 + side + 3) * 1.9 + hash(i, k + side + 5, seed) * 0.25;
    if (gate && Math.abs(m) < 1.6) h = 2.3 - (m > 0 ? 0.7 : 0);
    if (h > 0.45) blocks.push({ p: k ? [side * half, m] : [m, side * half], w: k ? 0.5 : STEP, d: k ? STEP : 0.5, h });
  }
  const ring = Array.from({ length: 16 }, (_, i) => i).filter((i) => i !== 2 && i !== 3).map((i) => { // Lücke zum Hof
    const a = i / 16 * 2 * Math.PI, o = [sin(a), cos(a)];
    return { o, p: [tower[0] + o[0] * 1.2, tower[1] + o[1] * 1.2], h: 1 + 3.3 * (0.5 - 0.5 * cos(a - 0.98)) + hash(i, 9, seed) * 0.5 };
  });
  const stone = masonry(RAMP.stone, 0.27, seed), look = (shift, low) => (U, V, out) => {
    stone(U + shift, V, out);
    if (hash((U + shift) >> 1, V >> 2, seed) < 0.34 - V * 0.012 + low) set(out, RAMP.leaf, 0.2 + hash(U + shift, V, seed) * 0.25); // Efeu
  };
  const flat = (p) => f.at([...p, 0]).slice(0, 2), seats = [[0, 0.95], [0.95, 0], [-0.95, 0]].map(([a, c]) => [fire[0] + a, fire[1] + c]);
  return {
    x, y, w: 2 * half + 0.5, d: 2 * half + 0.5, r: 5.2, h: 5, kind: 'ruin', type: 'ruin', thick: 0.32,
    door: flat([0, half + 0.2]), out: DIRS[front],
    rails: [...blocks, ...ring].map(({ p }) => [...flat(p), ...flat(p)]).concat([[...flat(fire), ...flat(fire)]]),
    seats: seats.map((s) => ({ way: [flat([0, half - 0.7]), flat([fire[0] - 0.8, fire[1] + 1.3]), flat(s)], face: f.dir([fire[0] - s[0], fire[1] - s[1], 0]).slice(0, 2) })),
    build(b) {
      quad(b, f, [-half, -half, 0.012], [2 * half, 0, 0], [0, 2 * half, 0], [0, 0, 1], (u, v, out) => { // Reste des Pflasters
        const X = Math.floor(u * 102), Y = Math.floor(v * 102), k = Y >> 3, s = X + (k % 2) * 5, i = Math.floor(s / 10);
        if (hash(i, k, seed) < 0.42) return false;
        set(out, RAMP.stone, Y % 8 === 0 || s % 10 === 0 ? 0.12 : 0.22 + hash(i, k, seed + 1) * 0.14);
      }, [102, 102]);
      blocks.forEach(({ p, w, d, h }, i) => box(b, f, [p[0] - w / 2, p[1] - d / 2, 0], [w, d, h], look(i * 7, 0), [RAMP.stone, 0.34 + (i % 3) * 0.04]));
      ring.forEach(({ o, p, h }, i) => box(b, frame(...f.at([...p, 0]).slice(0, 2), f.dir([...o, 0]).slice(0, 2)), [-0.27, -0.2, 0], [0.54, 0.4, h], look(i * 9, 0.05), [RAMP.stone, 0.34 + (i % 3) * 0.04]));
      for (let i = 0; i < 7; i++) { // heruntergefallene Steine
        const s = 0.16 + hash(i, 4, seed) * 0.16, px = (hash(i, 5, seed) - 0.5) * 5, py = -1.2 - hash(i, 6, seed) * 1.4;
        box(b, f, [px, py, 0], [s * 1.5, s, s], [RAMP.stone, 0.24]);
      }
      for (let i = 0; i < 8; i++) b.addBall(...f.at([fire[0] + cos(i * 0.785) * 0.34, fire[1] + sin(i * 0.785) * 0.34, 0.04]), 0.1, RAMP.stone, 0.26);
      box(b, f, [fire[0] - 0.25, fire[1] - 0.05, 0.03], [0.5, 0.1, 0.09], [RAMP.bark, 0.14]); box(b, f, [fire[0] - 0.05, fire[1] - 0.25, 0.08], [0.1, 0.5, 0.09], [RAMP.bark, 0.18]);
      for (const [i, [px, py]] of seats.entries()) box(b, f, i ? [px - 0.12, py - 0.4, 0] : [px - 0.4, py - 0.12, 0], i ? [0.24, 0.8, 0.2] : [0.8, 0.24, 0.2], [RAMP.bark, 0.28], [RAMP.bark, 0.42]);
    },
    lamps: ({ hour }) => (hour > 17.6 || hour < 0.5 ? [{ p: f.at([...fire, 0.6]), n: [0, 0, 1], r: 3.6 }] : []),
    live(g, { time, hour, calm, sky }) {
      if (!(hour > 17.6 || hour < 0.5) || sky.rain > 0.3) return;
      for (let i = 0; i < 12; i++) {
        const t = calm ? i / 12 : (time * 1.3 + i / 12) % 1, a = i * 2.4;
        g.ball(...f.at([fire[0] + Math.cos(a) * 0.12 * (1 - t), fire[1] + Math.sin(a) * 0.12 * (1 - t), 0.12 + t * 0.62]), 0.13 * (1 - t) + 0.02, RAMP.glow, 0.6 - t * 0.5);
      }
    },
  };
}
