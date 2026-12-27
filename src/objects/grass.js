import { RAMP } from '../palette.js';
import { noise, rng } from '../noise.js';
import { gust, WIND_DIR } from '../env.js';

/**
 * Grasfläche als Erdscholle.
 * @param {object} o
 * @param {number} o.x, o.y      Mitte in Kacheln
 * @param {number} o.w, o.d      Breite (x) und Tiefe (y) in Kacheln
 * @param {number} o.density     Halme pro Kachel
 * @param {number} o.flowers     Blumen pro Kachel
 * @param {number} o.thickness   Dicke der Erdschicht
 */
export function grass({ x = 0, y = 0, w = 12, d = 12, density = 24, flowers = 0.35, thickness = 1.3, seed = 1 } = {}) {
  const rand = rng(seed);
  const x0 = x - w / 2, y0 = y - d / 2;

  // Farbflecken der Wiese; Boden und Halme teilen sie sich, damit sie verschmelzen.
  const tone = (px, py) => 0.27 + (noise(px * 1.7 + 3, py * 1.7) - 0.5) * 0.24;
  const kind = (px, py) => (noise(px * 0.9 + 17, py * 0.9 + 5) > 0.64 ? RAMP.meadow : RAMP.grass);

  const blades = Array.from({ length: Math.round(w * d * density) }, () => {
    const bx = x0 + rand() * w, by = y0 + rand() * d;
    const lush = noise(bx * 1.3 + 8, by * 1.3 + 2);
    return { x: bx, y: by, h: 2 + Math.floor(rand() * 2.4 + lush * 2.6), ramp: kind(bx, by), tone: tone(bx, by) + (rand() - 0.5) * 0.08, phase: rand() * 6.28 };
  });
  const blooms = Array.from({ length: Math.round(w * d * flowers) }, () => ({
    x: x0 + 0.3 + rand() * (w - 0.6), y: y0 + 0.3 + rand() * (d - 0.6),
    h: 5 + Math.floor(rand() * 3), ramp: rand() < 0.65 ? RAMP.white : RAMP.yellow, phase: rand() * 6.28,
  }));

  function side(along, v, out) {
    const deep = v * thickness;
    const lip = 0.13 + noise(along * 3.1, 4) * 0.2; // überhängende Grasnarbe
    if (deep < lip) { out.ramp = RAMP.grass; out.amb = 0.36 - deep * 0.7; return; }
    if (deep > thickness * (0.62 + noise(along * 1.9 + 5, 11) * 0.4)) return false; // ausgefranste Unterkante
    const isStone = noise(along * 4.3 + 2, deep * 6 + 13) > 0.74;
    out.ramp = isStone ? RAMP.stone : RAMP.soil;
    out.amb = 0.4 - deep * 0.17 + (noise(along * 4, deep * 7) - 0.5) * 0.25 - (deep < lip + 0.08 ? 0.12 : 0);
  }

  return {
    still(g) {
      g.quad([x0, y0, 0], [w, 0, 0], [0, d, 0], [0, 0, 1], (u, v, out) => {
        const px = x0 + u * w, py = y0 + v * d;
        out.ramp = kind(px, py); out.amb = tone(px, py);
      });
      const down = [0, 0, -thickness];
      const sideX = (k) => (u, v, out) => side(u * w + k, v, out), sideY = (k) => (u, v, out) => side(u * d + k, v, out);
      g.quad([x0, y0 + d, 0], [w, 0, 0], down, [0, 1, 0], sideX(0));
      g.quad([x0, y0, 0], [w, 0, 0], down, [0, -1, 0], sideX(7));
      g.quad([x0 + w, y0, 0], [0, d, 0], down, [1, 0, 0], sideY(13));
      g.quad([x0, y0, 0], [0, d, 0], down, [-1, 0, 0], sideY(19));
    },

    live(g, { travel, time, wind }) {
      const lean = g.sideways(...WIND_DIR) / 23, lit = g.sun[2];
      // Halm wächst Pixel für Pixel nach oben, die Biegung nimmt quadratisch zu.
      const stalk = (b, bow, ramp, base, gain) => {
        g.project(b.x, b.y, 0);
        const px = Math.floor(g.px), py = Math.floor(g.py);
        for (let k = 0; k < b.h; k++) {
          const f = (k + 1) / b.h;
          g.put(px + Math.round(bow * f * f), py - k, g.pc + 0.02 + k * 0.0255, ramp, base + gain * f, lit);
        }
        return [px + Math.round(bow), py - b.h, g.pc + 0.05 + b.h * 0.0255];
      };
      for (const b of blades) {
        const s = gust(b.x, b.y, travel) * wind;
        const bow = lean * s * b.h * 0.85 + Math.sin(time * 2.6 + b.phase) * 0.55 * Math.min(1, wind * 1.5);
        stalk(b, bow, b.ramp, b.tone - 0.03, 0.1 + 0.13 * s); // Böen lassen die Spitzen aufleuchten
      }
      for (const b of blooms) {
        const s = gust(b.x, b.y, travel) * wind;
        const [px, py, c] = stalk(b, lean * s * 4 + Math.sin(time * 2 + b.phase) * 0.6 * Math.min(1, wind * 1.5), RAMP.grass, 0.2, 0.1);
        for (const [i, j] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) g.put(px + i, py + j, c, b.ramp, 0.42 - j * 0.08, lit);
        g.put(px, py, c + 0.01, b.ramp === RAMP.white ? RAMP.yellow : RAMP.bark, 0.35, lit);
      }
    },
  };
}
