import { RAMP } from '../palette.js';
import { noise, rng } from '../noise.js';
import { gust, WIND_DIR } from '../env.js';

// Laubbüschel: Zeichen = Helligkeit des Pixels innerhalb des Büschels
const STAMPS = [
  [' ++ ', '+oo-', ' o- '],
  ['++  ', 'ooo-', ' -- '],
  [' +o ', '+oo ', ' o--'],
  ['+o', 'o-'],
].map((rows) => rows.flatMap((row, j) => [...row].flatMap((c, i) => (c === ' ' ? [] : [[i - 2, j - 1, { '+': 0.07, o: 0, '-': -0.09 }[c]]]))));

/**
 * Laubbaum.
 * @param {object} o
 * @param {number} o.x, o.y     Standort in Kacheln
 * @param {number} o.size       1 = etwa 5 Kacheln hoch
 * @param {number} o.leaves     Dichte des Laubs
 * @param {number} o.seed       anderer Wert = anderer Baum
 */
export function tree({ x = 0, y = 0, size = 1, leaves = 1, seed = 1 } = {}) {
  const rand = rng(seed);
  const at = (r, a, z) => [x + Math.cos(a) * r * size, y + Math.sin(a) * r * size, z * size];

  // --- Krone: überlappende Laubkugeln, bewusst unsymmetrisch ---
  const start = rand() * 6.28;
  const blobs = [{ p: at(0.1, start, 4.1), r: 1.15 }, { p: at(0.35, start + 2, 4.85), r: 0.8 }];
  for (let i = 0; i < 6; i++) blobs.push({ p: at(1.05 + rand() * 0.35, start + i * 1.047 + rand() * 0.4, 3.2 + rand() * 0.75), r: 0.72 + rand() * 0.28 });
  blobs.push({ p: at(1.75, start + 0.6, 2.45), r: 0.55 }); // tiefer Ast, macht die Ansichten unterscheidbar
  for (const b of blobs) b.r *= size;
  const heart = [x, y, 3.5 * size];

  const foliage = [];
  for (const b of blobs) {
    const count = Math.round(230 * b.r * b.r * leaves / (size * size) * Math.max(1, size * size));
    for (let i = 0; i < count; i++) {
      // gleichmäßig auf der Kugel verteilt (Fibonacci) plus etwas Unordnung
      const nz = 1 - 2 * (i + 0.5) / count, a = i * 2.39996 + rand() * 0.5, q = Math.sqrt(1 - nz * nz);
      const n = [Math.cos(a) * q, Math.sin(a) * q, nz], r = b.r * (0.92 + rand() * 0.16);
      const p = n.map((v, k) => b.p[k] + v * r);
      if (blobs.some((o) => o !== b && Math.hypot(p[0] - o.p[0], p[1] - o.p[1], p[2] - o.p[2]) < o.r * 0.8)) continue;
      // Normale zwischen Büschel und ganzer Krone: ergibt große, ruhige Lichtflächen
      const out = p.map((v, k) => v - heart[k]), len = Math.hypot(...out) || 1;
      const m = n.map((v, k) => v * 0.65 + out[k] / len * 0.35), ml = Math.hypot(...m);
      foliage.push({
        x: p[0], y: p[1], z: p[2], nx: m[0] / ml, ny: m[1] / ml, nz: m[2] / ml,
        amb: 0.27 + nz * 0.09 + (rand() - 0.5) * 0.07,
        stamp: STAMPS[Math.floor(rand() * STAMPS.length)], phase: rand() * 6.28,
      });
    }
  }

  // --- Holz: Kugelketten entlang der Äste ---
  const wood = [];
  const limb = (a, b, ra, rb) => {
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 14);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      wood.push([...a.map((v, k) => v + (b[k] - v) * t), (ra + (rb - ra) * t) * size]);
    }
  };
  const knee = at(0.12, start + 3, 1.3), fork = at(0.06, start, 2.5);
  limb(at(0, 0, 0), knee, 0.33, 0.25);
  limb(knee, fork, 0.25, 0.21);
  for (let i = 0; i < 5; i++) { // Wurzelanläufe
    const a = start + i * 1.257 + rand() * 0.5;
    limb(at(0.12, a, 0.38), at(0.5 + rand() * 0.18, a, 0), 0.17, 0.06);
  }
  for (const b of blobs.slice(0, -1)) limb(fork, b.p, 0.15, 0.05);
  limb(knee, blobs.at(-1).p, 0.12, 0.05);

  // Fallende Blätter brauchen keinen Zustand, ihre Bahn folgt allein aus der Zeit.
  const falling = Array.from({ length: 7 }, () => ({ a: rand() * 6.28, r: 0.6 + rand(), z: 2.4 + rand(), t: rand(), phase: rand() * 6.28 }));

  /** Auslenkung an einem Punkt: oben schwingt der Baum stärker. */
  const sway = (px, py, pz, { travel, time, wind }) =>
    (gust(px, py, travel) * 0.2 + Math.sin(time * 1.3 + x) * 0.035) * wind * (pz / (4 * size));

  return {
    still(g) {
      for (const [px, py, pz, r] of wood) {
        g.ball(px, py, pz, r, RAMP.bark, 0.2 + Math.min(0.06, pz * 0.05), (nx, ny) => {
          const furrow = noise(Math.atan2(ny, nx) * 1.6 + 6, pz * 0.7);
          return (furrow - 0.5) * 0.42;
        });
      }
    },

    shadow(g, env) {
      for (const [px, py, pz, r] of wood) g.cast(px, py, pz, r);
      for (const l of foliage) {
        const s = sway(l.x, l.y, l.z, env);
        g.cast(l.x + WIND_DIR[0] * s, l.y + WIND_DIR[1] * s, l.z, 0.1);
      }
    },

    live(g, env) {
      const { travel, time, wind } = env, [lx, ly, lz] = g.sun, F = g.F;
      // Dunkler Kern, damit zwischen den Büscheln Tiefe statt Himmel liegt
      for (const { p, r } of blobs) {
        const s = sway(...p, env);
        g.ball(p[0] + WIND_DIR[0] * s, p[1] + WIND_DIR[1] * s, p[2], r * 0.86, RAMP.leaf, 0.12);
      }
      for (const l of foliage) {
        if (l.nx * F[0] + l.ny * F[1] + l.nz * F[2] < -0.25) continue; // Rückseite der Krone
        const s = sway(l.x, l.y, l.z, env);
        const flutter = Math.sin(time * 5 + l.phase) * gust(l.x, l.y, travel) * wind;
        g.project(l.x + WIND_DIR[0] * s, l.y + WIND_DIR[1] * s, l.z + flutter * 0.03);
        const px = Math.round(g.px), py = Math.round(g.py), c = g.pc;
        const lit = Math.max(0, l.nx * lx + l.ny * ly + l.nz * lz), amb = l.amb + flutter * 0.045;
        for (const [i, j, v] of l.stamp) g.put(px + i, py + j, c, RAMP.leaf, amb + v, lit);
      }
      if (wind < 0.05) return;
      for (const f of falling) {
        const t = (travel * 0.045 + f.t) % 1, [fx, fy, fz] = at(f.r, f.a, f.z);
        const drift = t * 3.2 + Math.sin(t * 20 + f.phase) * 0.18;
        g.project(fx + WIND_DIR[0] * drift, fy + WIND_DIR[1] * drift, Math.max(0.05, fz * (1 - t)));
        const px = Math.round(g.px), py = Math.round(g.py), flat = Math.sin(t * 40 + f.phase) > 0;
        g.put(px, py, g.pc + 0.1, RAMP.leaf, 0.4, lz);
        g.put(px + (flat ? 1 : 0), py + (flat ? 0 : 1), g.pc + 0.1, RAMP.leaf, 0.3, lz);
      }
    },
  };
}
