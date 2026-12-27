import { RAMP } from '../palette.js';
import { noise, rng } from '../noise.js';
import { FALL, SIDE, TOP } from '../scene.js';
import { WATER_DEPTH } from '../terrain.js';

// Farbflecken der Wiese hängen an der Weltposition, deshalb gehen Felder nahtlos ineinander über.
// Den Boden färbt der Shader GROUND mit denselben Formeln.
const tone = (x, y) => 0.27 + (noise(x * 1.7 + 3, y * 1.7) - 0.5) * 0.24;
const kindAt = (x, y) => (noise(x * 0.9 + 17, y * 0.9 + 5) > 0.64 ? RAMP.meadow : RAMP.grass);

/**
 * Grasfläche, an offenen Kanten als Erdscholle.
 * @param {object} o
 * @param {number} o.x, o.y      Mitte in Kacheln
 * @param {number} o.w, o.d      Breite (x) und Tiefe (y) in Kacheln
 * @param {number} o.density     Halme pro Kachel
 * @param {number} o.flowers     Blumen pro Kachel
 * @param {number} o.thickness   Dicke der Erdschicht
 * @param {object} o.land       Gelände mit Wasser und Wegen (siehe terrain.js)
 * @param {string[]} o.edges     Seiten, an denen die Welt endet und Erde zu sehen ist
 */
export function grass({ x = 0, y = 0, w = 12, d = 12, density = 24, flowers = 0.35, thickness = 1.3, land, edges = ['south', 'north', 'east', 'west'], seed = 1 } = {}) {
  const x0 = x - w / 2, y0 = y - d / 2;

  return {
    x, y, r: Math.hypot(w, d) / 2, h: 0.5, kind: 'grass',

    build(b) {
      b.addGround([x0, y0, 0], [w, 0, 0], [0, d, 0], [0, 0, 1], TOP);
      const walls = {
        south: [[x0, y0 + d], [w, 0], [0, 1], 0], north: [[x0, y0], [w, 0], [0, -1], 7],
        east: [[x0 + w, y0], [0, d], [1, 0], 13], west: [[x0, y0], [0, d], [-1, 0], 19],
      };
      for (const name of edges) {
        const [o, e, n, shift] = walls[name];
        b.addGround([...o, 0], [...e, 0], [0, 0, -thickness], [...n, 0], SIDE, shift);
        b.addGround([...o, -WATER_DEPTH], [...e, 0], [0, 0, -4.4], [...n, 0], FALL); // Wasserfall, wo der Fluss die Kante erreicht
      }

      const rand = rng(seed);
      for (let i = Math.round(w * d * density); i > 0; i--) {
        const bx = x0 + rand() * w, by = y0 + rand() * d, shore = land.water(bx, by);
        if (shore < 0.06 || land.path(bx, by) < 0.02 + rand() * 0.12) continue;
        const reed = shore < 0.5 ? 2 + Math.floor(rand() * 4) : 0; // am Ufer wächst Schilf
        const h = 2 + Math.floor(rand() * 2.4 + noise(bx * 1.3 + 8, by * 1.3 + 2) * 2.6) + reed;
        b.addBlade(bx, by, h, kindAt(bx, by), tone(bx, by) + (rand() - 0.5) * 0.08 - 0.03, rand());
      }
      for (let i = Math.round(w * d * flowers); i > 0; i--) {
        const bx = x0 + 0.3 + rand() * (w - 0.6), by = y0 + 0.3 + rand() * (d - 0.6);
        if (land.water(bx, by) < 0.2 || land.path(bx, by) < 0.15) continue;
        b.addBlade(bx, by, 5 + Math.floor(rand() * 3), RAMP.grass, 0.2, rand(), rand() < 0.65 ? RAMP.white : RAMP.yellow);
      }
    },
  };
}
