// Kleines am und im Wasser: Felsen und Seerosen.
import { RAMP } from '../palette.js';
import { noise, rng } from '../noise.js';
import { WATER_DEPTH } from '../terrain.js';

/** Fels aus ein paar Brocken. z ist die Höhe des Untergrunds. */
export function rock({ x = 0, y = 0, z = 0, size = 0.4, seed = 1 } = {}) {
  const rand = rng(seed);
  const lumps = [[x, y, z + size * 0.2, size], ...Array.from({ length: 2 }, () => {
    const a = rand() * 6.28, r = size * (0.4 + rand() * 0.3);
    return [x + Math.cos(a) * size * 0.9, y + Math.sin(a) * size * 0.9, z + r * 0.2, r];
  })];
  return {
    x, y, r: size * 2, h: size + 0.2, kind: 'rock',
    still(g) {
      for (const [px, py, pz, r] of lumps) {
        g.ball(px, py, pz, r, RAMP.stone, 0.2, (nx, ny, nz) => {
          const facet = noise(nx * 2 + seed, ny * 2 + nz) - 0.5; // kantige Flächen statt glatter Kugel
          return facet * 0.35 + (nz > 0.75 ? 0.08 : 0);
        });
      }
    },
    shadowStill(g) { for (const [px, py, pz, r] of lumps) g.cast(px, py, pz + r * 0.6, r); },
  };
}

/** Eine Gruppe Seerosen auf dem Wasserspiegel. */
export function lilies({ x = 0, y = 0, count = 5, seed = 1 } = {}) {
  const rand = rng(seed);
  const pads = Array.from({ length: count }, () => ({ x: x + (rand() - 0.5) * 1.8, y: y + (rand() - 0.5) * 1.8, w: rand() < 0.5 ? 3 : 2, notch: rand() < 0.5 ? -1 : 1, bloom: rand() < 0.35 }));
  return {
    x, y, r: 1.5, h: 0.4, kind: 'lilies',
    still(g) {
      for (const p of pads) {
        g.project(p.x, p.y, -WATER_DEPTH + 0.03);
        const px = Math.round(g.px), py = Math.round(g.py), c = g.pc, lit = g.sun[2];
        for (let j = -1; j <= 1; j++) for (let i = -p.w; i <= p.w; i++) {
          if (Math.abs(i) + Math.abs(j) > p.w || (j === 0 && i === p.w * p.notch)) continue;
          g.put(px + i, py + j, c, RAMP.leaf, j > 0 ? 0.24 : 0.4, lit);
        }
        if (p.bloom) for (const [i, j, amb] of [[0, -3, 0.5], [-1, -2, 0.42], [0, -2, 0.55], [1, -2, 0.42], [0, -1, 0.35]]) g.put(px + i, py + j, c + 0.08, RAMP.blossom, amb, lit);
      }
    },
  };
}
