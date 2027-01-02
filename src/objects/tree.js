import { RAMP } from '../palette.js';
import { rng } from '../noise.js';
import { WIND_DIR } from '../env.js';
import { BARK, CORE, TWIG } from '../scene.js';
import { STAMP_COUNT, SWAY_MAX } from '../shaders.js';
import { cos, hypot, sin } from '../exact.js';
import { foliage } from '../season.js';
import { bears, ownOf } from '../shake.js';

const models = new Map();

/** Form eines Baums, um den Nullpunkt gebaut. Bäume mit gleichen Angaben teilen sie sich. */
function model(size, leaves, seed) {
  const key = `${size}|${leaves}|${seed}`;
  if (!models.has(key)) models.set(key, build(size, leaves, seed));
  return models.get(key);
}

function build(size, leaves, seed) {
  const rand = rng(seed);
  const at = (r, a, z) => [cos(a) * r * size, sin(a) * r * size, z * size];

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
      const n = [cos(a) * q, sin(a) * q, nz], r = b.r * (0.92 + rand() * 0.16);
      const p = n.map((v, k) => b.p[k] + v * r);
      if (blobs.some((o) => o !== b && hypot(p[0] - o.p[0], p[1] - o.p[1], p[2] - o.p[2]) < o.r * 0.8)) continue;
      // Normale zwischen Büschel und ganzer Krone: ergibt große, ruhige Lichtflächen
      const out = p.map((v, k) => v - heart[k]), len = hypot(...out) || 1;
      const m = n.map((v, k) => v * 0.65 + out[k] / len * 0.35), ml = hypot(...m);
      foliage.push({
        x: p[0], y: p[1], z: p[2], nx: m[0] / ml, ny: m[1] / ml, nz: m[2] / ml,
        amb: 0.27 + nz * 0.09 + (rand() - 0.5) * 0.07,
        stamp: Math.floor(rand() * STAMP_COUNT), phase: rand(),
      });
    }
  }

  // --- Holz: Kugelketten entlang der Äste ---
  const wood = [];
  const limb = (a, b, ra, rb) => {
    const steps = Math.ceil(hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 14);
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

  // Feine Zweige, sichtbar erst, wenn das Laub fällt
  const twigs = [], sprout = rng(seed + 500);
  for (const b of blobs) for (let i = 0; i < 4; i++) {
    const a = start + i * 1.57 + sprout() * 1.2, up = 0.25 + sprout() * 0.7, q = b.r * (0.75 + sprout() * 0.35), flat = Math.sqrt(1 - up * up), steps = Math.ceil(q * 10);
    for (let k = 1; k <= steps; k++) { const t = k / steps * q; twigs.push([b.p[0] + cos(a) * flat * t, b.p[1] + sin(a) * flat * t, b.p[2] + up * t, 0.05 - 0.02 * k / steps]); }
  }

  // Fallende Blätter brauchen keinen Zustand, ihre Bahn folgt allein aus der Zeit.
  const falling = Array.from({ length: 7 }, () => ({ p: at(0.6 + rand(), rand() * 6.28, 2.4 + rand()), t: rand(), phase: rand() * 6.28 }));

  // Stellen für Obst, außen an den unteren Laubkugeln
  const hangs = blobs.slice(2).flatMap((b, i) => [-0.5, 0.5].map((d) => { const l = hypot(b.p[0], b.p[1]) || 1, c = cos(d + i * 0.13), s = sin(d + i * 0.13), ux = b.p[0] / l, uy = b.p[1] / l; return [b.p[0] + (ux * c - uy * s) * b.r * 1.05, b.p[1] + (ux * s + uy * c) * b.r * 1.05, b.p[2] + b.r * (0.45 - 0.8 * ((i * 0.37 + d + 1) % 1))]; }));

  return { blobs, foliage, wood, twigs, falling, hangs };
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
  const m = model(size, leaves, seed), idle = ownOf(x); // jeder Baum schwankt und färbt sich für sich, so genau wie im Puffer
  const [wx, wy] = WIND_DIR;

  return {
    x, y, r: 2.4 * size, h: 5.8 * size, kind: 'tree', picked: false, // heute schon geschüttelt

    build(b) {
      for (const [px, py, pz, r] of m.wood) b.addBall(x + px, y + py, pz, r, RAMP.bark, 0.2 + Math.min(0.06, pz * 0.05), BARK);
      for (const [px, py, pz, r] of m.twigs) b.addBall(x + px, y + py, pz, r, RAMP.bark, 0.24, TWIG, 0, idle * 6.2832);
      // Dunkler Kern, damit zwischen den Büscheln Tiefe statt Himmel liegt
      for (const { p, r } of m.blobs) b.addBall(x + p[0], y + p[1], p[2], r * 0.86, RAMP.leaf, 0.12, CORE, p[2] / (4 * size), idle * 6.2832);
      // Je weiter oben, desto stärker schwankt das Laub
      for (const l of m.foliage) b.addLeaf(x + l.x, y + l.y, l.z, l.nx, l.ny, l.nz, l.amb, l.stamp, l.phase, l.z / (4 * size) / SWAY_MAX, idle);
    },

    live(g, { travel, wind, season }) {
      const fruit = this.picked ? null : bears(x, season.kind);
      if (fruit && fruit !== 'nut') for (const p of m.hangs) {
        g.project(x + p[0], y + p[1], p[2]);
        const px = Math.round(g.px), py = Math.round(g.py), c = g.pc + 0.8, put = (i, j, k) => g.put(px + i, py + j, c, RAMP.tile, k, g.sun[2]);
        if (fruit === 'apple') { put(0, -1, 0.3); put(1, -1, 0.24); put(-1, 0, 0.3); put(0, 0, 0.42); put(1, 0, 0.24); put(0, 1, 0.16); put(1, 1, 0.1); } else { put(-1, 0, 0.26); put(0, 0, 0.16); put(-1, 1, 0.08); put(0, 1, 0.08); put(2, 1, 0.26); put(3, 1, 0.16); put(2, 2, 0.08); put(3, 2, 0.08); }
      }
      const { color, bare, bloom } = foliage(idle, season), ramp = RAMP[bloom > 0.3 ? 'blossom' : color];
      if (wind < 0.05 || bare > 0.95) return;
      for (const f of m.falling) {
        const turns = travel * 0.045 + f.t + x * 0.37, u = turns - Math.floor(turns);
        const drift = u * 3.2 + sin(u * 20 + f.phase) * 0.18;
        g.project(x + f.p[0] + wx * drift, y + f.p[1] + wy * drift, Math.max(0.05, f.p[2] * (1 - u)));
        const px = Math.round(g.px), py = Math.round(g.py), flat = sin(u * 40 + f.phase) > 0;
        g.put(px, py, g.pc + 0.1, ramp, 0.4, g.sun[2]);
        g.put(px + (flat ? 1 : 0), py + (flat ? 0 : 1), g.pc + 0.1, ramp, 0.3, g.sun[2]);
      }
    },
  };
}
