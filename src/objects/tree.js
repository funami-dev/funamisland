import { RAMP } from '../palette.js';
import { noise, rng } from '../noise.js';
import { gust, WIND_DIR } from '../env.js';
import { S } from '../raster.js';

// Laubbüschel: Zeichen = Helligkeit des Pixels innerhalb des Büschels
const STAMPS = [
  [' ++ ', '+oo-', ' o- '],
  ['++  ', 'ooo-', ' -- '],
  [' +o ', '+oo ', ' o--'],
  ['+o', 'o-'],
].map((rows) => rows.flatMap((row, j) => [...row].flatMap((c, i) => (c === ' ' ? [] : [[i - 2, j - 1, { '+': 0.07, o: 0, '-': -0.09 }[c]]]))));

const models = new Map();

/** Form eines Baums, um den Nullpunkt gebaut. Bäume mit gleichen Angaben teilen sie sich. */
function model(size, leaves, seed) {
  const key = `${size}|${leaves}|${seed}`;
  if (!models.has(key)) models.set(key, build(size, leaves, seed));
  return models.get(key);
}

function build(size, leaves, seed) {
  const rand = rng(seed);
  const at = (r, a, z) => [Math.cos(a) * r * size, Math.sin(a) * r * size, z * size];

  // --- Krone: überlappende Laubkugeln, bewusst unsymmetrisch ---
  const start = rand() * 6.28;
  const blobs = [{ p: at(0.1, start, 4.1), r: 1.15 }, { p: at(0.35, start + 2, 4.85), r: 0.8 }];
  for (let i = 0; i < 6; i++) blobs.push({ p: at(1.05 + rand() * 0.35, start + i * 1.047 + rand() * 0.4, 3.2 + rand() * 0.75), r: 0.72 + rand() * 0.28 });
  blobs.push({ p: at(1.75, start + 0.6, 2.45), r: 0.55 }); // tiefer Ast, macht die Ansichten unterscheidbar
  for (const b of blobs) b.r *= size;
  const heart = [0, 0, 3.5 * size];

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
  const falling = Array.from({ length: 7 }, () => ({ p: at(0.6 + rand(), rand() * 6.28, 2.4 + rand()), t: rand(), phase: rand() * 6.28 }));

  /** Sichtbares Laub für den aktuellen Blickwinkel und Sonnenstand, vorderstes zuerst. */
  let seen, version = -1;
  function view(g) {
    if (version === g.version) return seen;
    version = g.version;
    const { R, U, F, sun: L } = g, dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;
    seen = foliage.filter((l) => dot(F, l.nx, l.ny, l.nz) >= -0.25).map((l) => ({
      x: l.x, y: l.y, k: l.z / (4 * size), amb: l.amb, stamp: l.stamp, phase: l.phase,
      sx: S * dot(R, l.x, l.y, l.z), sy: -S * dot(U, l.x, l.y, l.z), c: dot(F, l.x, l.y, l.z),
      lit: Math.max(0, dot(L, l.nx, l.ny, l.nz)),
    })).sort((a, b) => b.c - a.c);
    return seen;
  }

  return { blobs, foliage, wood, falling, view };
}

/**
 * Laubbaum.
 * @param {object} o
 * @param {number} o.x, o.y     Standort in Kacheln
 * @param {number} o.size       1 = etwa 5 Kacheln hoch
 * @param {number} o.leaves     Dichte des Laubs
 * @param {number} o.seed       anderer Wert = anderer Baum
 */
export function tree({ x = 0, y = 0, size = 1, leaves = 1, seed = 1 } = {}) {
  const m = model(size, leaves, seed);
  const [wx, wy] = WIND_DIR;
  /** Auslenkung an einem Punkt; k ist die relative Höhe, oben schwingt der Baum stärker. */
  const sway = (px, py, k, idle, { travel, wind }) => (gust(px, py, travel) * 0.2 + idle) * wind * k;
  const idleAt = (time) => Math.sin(time * 1.3 + x) * 0.035;

  return {
    x, y, r: 2.4 * size, h: 5.8 * size, kind: 'tree',

    still(g) {
      for (const [px, py, pz, r] of m.wood) {
        g.ball(x + px, y + py, pz, r, RAMP.bark, 0.2 + Math.min(0.06, pz * 0.05), (nx, ny) => {
          const furrow = noise(Math.atan2(ny, nx) * 1.6 + 6, pz * 0.7);
          return (furrow - 0.5) * 0.42;
        });
      }
    },

    shadowStill(g) {
      for (const [px, py, pz, r] of m.wood) g.cast(x + px, y + py, pz, r);
    },

    shadow(g, env) {
      const idle = idleAt(env.time);
      for (const l of m.foliage) {
        const s = sway(x + l.x, y + l.y, l.z / (4 * size), idle, env);
        g.cast(x + l.x + wx * s, y + l.y + wy * s, l.z, 0.1);
      }
    },

    live(g, env) {
      const { travel, time, wind } = env, idle = idleAt(time), leaf = RAMP.leaf;
      // Dunkler Kern, damit zwischen den Büscheln Tiefe statt Himmel liegt
      for (const { p, r } of m.blobs) {
        const s = sway(x + p[0], y + p[1], p[2] / (4 * size), idle, env);
        g.ball(x + p[0] + wx * s, y + p[1] + wy * s, p[2], r * 0.86, leaf, 0.12);
      }
      const { R, U, F } = g;
      const mx = S * (R[0] * wx + R[1] * wy), my = -S * (U[0] * wx + U[1] * wy), mc = F[0] * wx + F[1] * wy; // Wind im Bild
      g.project(x, y, 0);
      const { px: ox, py: oy, pc: oc } = g;
      for (const l of m.view(g)) {
        const sx = ox + l.sx, sy = oy + l.sy;
        if (sx < -8 || sx > g.w + 8 || sy < -8 || sy > g.h + 8) continue;
        const blow = gust(x + l.x, y + l.y, travel), s = (blow * 0.2 + idle) * wind * l.k;
        const flutter = Math.sin(time * 5 + l.phase) * blow * wind;
        const px = Math.round(sx + mx * s), py = Math.round(sy + my * s - flutter * 0.6), c = oc + l.c + mc * s, amb = l.amb + flutter * 0.045;
        for (const [i, j, v] of l.stamp) g.put(px + i, py + j, c, leaf, amb + v, l.lit);
      }
      if (wind < 0.05) return;
      for (const f of m.falling) {
        const turns = travel * 0.045 + f.t + x * 0.37, u = turns - Math.floor(turns);
        const drift = u * 3.2 + Math.sin(u * 20 + f.phase) * 0.18;
        g.project(x + f.p[0] + wx * drift, y + f.p[1] + wy * drift, Math.max(0.05, f.p[2] * (1 - u)));
        const px = Math.round(g.px), py = Math.round(g.py), flat = Math.sin(u * 40 + f.phase) > 0;
        g.put(px, py, g.pc + 0.1, leaf, 0.4, g.sun[2]);
        g.put(px + (flat ? 1 : 0), py + (flat ? 0 : 1), g.pc + 0.1, leaf, 0.3, g.sun[2]);
      }
    },
  };
}
