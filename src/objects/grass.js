import { RAMP } from '../palette.js';
import { noise, rng } from '../noise.js';
import { hypot } from '../exact.js';

// Farbflecken der Wiese hängen an der Weltposition, deshalb gehen Felder nahtlos ineinander über.
// Den Boden färbt der Shader GROUND mit denselben Formeln.
const tone = (x, y) => 0.27 + (noise(x * 1.7 + 3, y * 1.7) - 0.5) * 0.24;
const kindAt = (x, y) => (noise(x * 0.9 + 17, y * 0.9 + 5) > 0.64 ? RAMP.meadow : RAMP.grass);

/**
 * Halme und Blumen eines Feldes. Den Boden selbst zeichnet der Shader GROUND.
 * @param {object} o
 * @param {number} o.x, o.y      Mitte in Kacheln
 * @param {number} o.w, o.d      Breite (x) und Tiefe (y) in Kacheln
 * @param {number} o.density     Halme pro Kachel
 * @param {number} o.flowers     Blumen pro Kachel
 * @param {object} o.land       Gelände mit Wasser und Wegen (siehe terrain.js)
 * @param {object[]} o.bare     Äcker, auf denen kein Gras wächst
 */
export function grass({ x = 0, y = 0, w = 12, d = 12, density = 24, flowers = 0.35, land, bare = [], seed = 1 } = {}) {
  const x0 = x - w / 2, y0 = y - d / 2;

  return {
    x, y, r: hypot(w, d) / 2, h: 0.5, kind: 'grass',

    build(b) {
      const rand = rng(seed), acres = bare.filter((a) => Math.abs(a.x - x) < (a.w + w) / 2 && Math.abs(a.y - y) < (a.d + d) / 2);
      const tilled = (px, py) => acres.some((a) => Math.abs(a.x - px) < a.w / 2 && Math.abs(a.y - py) < a.d / 2);
      for (let i = Math.round(w * d * density); i > 0; i--) {
        const bx = x0 + rand() * w, by = y0 + rand() * d, shore = land.water(bx, by);
        const inland = land.inland(bx, by);
        if (inland < -0.1) { // Dünengras in Büscheln auf dem oberen Strand
          if (land.steep(bx, by) < 0.2 && land.coast(bx, by) > 3 && noise(bx * 1.5 + 6, by * 1.5) > 0.64 && land.path(bx, by) > 0.2) {
            b.addBlade(bx, by, 4 + Math.floor(rand() * 5), rand() < 0.6 ? RAMP.straw : RAMP.meadow, 0.2 + rand() * 0.12, rand(), 0, land.height(bx, by));
          }
          continue;
        }
        if (shore < 0.06 || tilled(bx, by) || land.path(bx, by) < 0.02 + rand() * 0.12) continue;
        const reed = shore < 0.5 ? 2 + Math.floor(rand() * 4) : 0; // am Ufer wächst Schilf
        const h = 2 + Math.floor(rand() * 2.4 + noise(bx * 1.3 + 8, by * 1.3 + 2) * 2.6) + reed;
        b.addBlade(bx, by, h, kindAt(bx, by), tone(bx, by) + (rand() - 0.5) * 0.08 - 0.03, rand());
      }
      for (let i = Math.round(w * d * flowers); i > 0; i--) {
        const bx = x0 + 0.3 + rand() * (w - 0.6), by = y0 + 0.3 + rand() * (d - 0.6);
        if (land.water(bx, by) < 0.2 || land.inland(bx, by) < 0.1 || land.path(bx, by) < 0.15 || tilled(bx, by)) continue;
        b.addBlade(bx, by, 5 + Math.floor(rand() * 3), RAMP.grass, 0.2, rand(), rand() < 0.65 ? RAMP.white : RAMP.yellow);
      }
      for (let i = Math.round(w * d * (0.25 + flowers * 0.5)); i > 0; i--) { // Krokusse, nur im Frühling
        const bx = x0 + rand() * w, by = y0 + rand() * d;
        if (noise(bx * 0.7 + 11, by * 0.7 + 23) < 0.55 || land.water(bx, by) < 0.2 || land.inland(bx, by) < 0.1 || land.path(bx, by) < 0.1 || tilled(bx, by)) continue;
        b.addBlade(bx, by, 2 + Math.floor(rand() * 2), RAMP.grass, 0.2, rand(), [RAMP.blossom, RAMP.paint, RAMP.white][Math.floor(rand() * 3)], 0, true);
      }
    },
  };
}
